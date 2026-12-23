import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type { z } from 'astro/zod';
import { categories } from '../src/data/categories';
import { kyuseiStars, rokuseiTypes } from '../src/data/result-types';
import { articleSchema } from '../src/lib/article-schema';
import { readImageSize } from '../src/lib/image-size';

const root = process.cwd();
const articlesDir = path.join(root, 'src/content/articles');
const errors: string[] = [];
const warnings: string[] = [];

const charLength = (value: string) => [...value].length;

const forbiddenPublicText: { label: string; pattern: RegExp }[] = [
  { label: '会社の法人名（株式会社・有限会社・合同会社、運営会社の名称）', pattern: /株式会社|有限会社|合同会社|ギミックプラス|Gimmick|gm-plus/i },
  { label: '運営者向けのメモ', pattern: /野澤|TODO|FIXME|運営メモ|作業メモ|運営者向け|編集メモ/ },
  { label: '予定の告知', pattern: /近日公開|準備中|今後追加|追加予定|公開予定|順次公開/ },
  { label: 'ダミー・仮の文', pattern: /ダミー|プレースホルダ|ここに.{0,12}(入れる|記載|書く)|example\.com|lorem ipsum/i },
];

function report(file: string, messages: string[]): void {
  errors.push(`${file}\n${messages.map((message) => `  - ${message}`).join('\n')}`);
}

function formatIssue(issue: z.core.$ZodIssue): string {
  if (issue.code === 'unrecognized_keys') {
    const keys = 'keys' in issue && Array.isArray(issue.keys) ? issue.keys.join(', ') : '';
    return `未対応のフィールドです${keys ? `: ${keys}` : ''}。CONTENT_GUIDE.md にある項目だけを書いてください`;
  }
  const where = issue.path.map(String).join('.');
  return where ? `${where}: ${issue.message}` : issue.message;
}

if (!fs.existsSync(articlesDir)) {
  console.error('src/content/articles がありません。');
  process.exit(1);
}

const slugs = new Set<string>();
let count = 0;

for (const entry of fs.readdirSync(articlesDir, { withFileTypes: true })) {
  if (entry.name.startsWith('.')) continue;
  if (entry.isDirectory()) {
    report(entry.name, ['記事ディレクトリの中にフォルダは置けません。直下の .md だけにしてください']);
    continue;
  }
  if (!entry.name.endsWith('.md')) {
    report(entry.name, ['記事は .md ファイルだけです']);
    continue;
  }

  const slug = entry.name.slice(0, -3);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    report(entry.name, ['ファイル名は半角英小文字・数字・ハイフンだけにしてください（例: shichu-love-basics.md）']);
    continue;
  }
  if (slug === 'page') {
    report(entry.name, ['ファイル名 page.md は一覧ページと衝突するので使えません']);
    continue;
  }
  if (slugs.has(slug)) {
    report(entry.name, ['同じスラッグの記事が重複しています']);
    continue;
  }
  slugs.add(slug);
  const raw = fs.readFileSync(path.join(articlesDir, entry.name), 'utf8');

  let parsed: matter.GrayMatterFile<string>;
  try {
    parsed = matter.read(path.join(articlesDir, entry.name));
  } catch (error) {
    report(entry.name, [`フロントマターを読めません: ${error instanceof Error ? error.message : String(error)}`]);
    continue;
  }

  const result = articleSchema.safeParse(parsed.data);
  if (!result.success) {
    report(entry.name, result.error.issues.map((issue) => formatIssue(issue)));
    continue;
  }

  const data = result.data;
  const extra: string[] = [];
  if (!parsed.content.trim()) extra.push('本文が空です');

  const expected = [`/thumbnails/${slug}.webp`, `/thumbnails/${slug}.png`];
  if (!expected.includes(data.thumbnail)) {
    extra.push(`thumbnail は ${expected.join(' または ')} にしてください。ファイル名と揃えます`);
  } else {
    const imagePath = path.join(root, 'public', data.thumbnail);
    if (!fs.existsSync(imagePath)) {
      extra.push(`画像ファイルがありません: public${data.thumbnail}`);
    } else {
      const size = readImageSize(imagePath);
      if (!size) {
        extra.push('画像サイズを読めません。1200x630 の PNG または WebP にしてください');
      } else if (size.width !== 1200 || size.height !== 630) {
        extra.push(`画像は 1200x630 にしてください（いま ${size.width}x${size.height}）`);
      }
    }
  }

  const seenTags = new Set<string>();
  for (const tag of data.tags) {
    if (seenTags.has(tag)) extra.push(`タグが重複しています: ${tag}`);
    seenTags.add(tag);
    if (tag === 'page') extra.push('タグに page は使えません');
  }

  if (data.updatedAt && data.updatedAt.getTime() < data.publishedAt.getTime()) {
    extra.push('updatedAt は publishedAt より前の日付にできません');
  }

  // 読者に見える文章に、運営メモ・予定の告知・会社名・ダミー文を入れない（CONTENT_GUIDE.md 8章）
  for (const rule of forbiddenPublicText) {
    if (rule.pattern.test(raw)) extra.push(`公開ページに書けない表現があります（${rule.label}）。削除するか、読者向けの文章に直してください`);
  }

  if (extra.length > 0) {
    report(entry.name, extra);
    continue;
  }

  // AIで記事を書くときのルール（CONTENT_GUIDE.md 11章）のうち、機械的に見られる項目。
  // 既存記事や自動投稿を止めないよう、ここでは失敗にせず警告として表示する。
  if (!data.draft) {
    const warn: string[] = [];
    if (data.sources.length === 0) warn.push('sources が空です。出典・参考の節が出ません。内容に合う信頼できる出典を入れてください');
    const titleLen = charLength(data.title);
    if (titleLen < 32 || titleLen > 45) warn.push(`title は32〜45文字が目安です（いま ${titleLen}文字）`);
    const descLen = charLength(data.description);
    if (descLen < 80 || descLen > 120) warn.push(`description は80〜120文字が目安です（いま ${descLen}文字）`);
    if (data.tags.length < 3 || data.tags.length > 5) warn.push(`tags は3〜5個が目安です（いま ${data.tags.length}個）`);

    const internal = new Set<string>();
    for (const match of parsed.content.matchAll(/\]\((\/articles\/[^)#?\s]*)/g)) {
      const target = match[1].replace(/^\/articles\//, '').replace(/\/$/, '');
      if (target && target !== slug) internal.add(target);
    }
    if (internal.size < 2) warn.push(`本文からほかの記事へのリンクは2〜3本が目安です（いま ${internal.size}本）`);

    if (warn.length > 0) {
      warnings.push(`${entry.name}\n${warn.map((message) => `  - ${message}`).join('\n')}`);
    }
  }

  count += 1;
  const state = data.draft ? '非公開 draft: true' : '公開';
  console.log(`OK ${entry.name}（${state}）`);
}

for (const category of categories) {
  if (!category.pillarSlug) continue;
  const pillar = path.join(articlesDir, `${category.pillarSlug}.md`);
  if (!fs.existsSync(pillar)) {
    report(`categories.ts (${category.id})`, [
      `pillarSlug「${category.pillarSlug}」に対応する src/content/articles/${category.pillarSlug}.md がありません`,
    ]);
  }
}

if (rokuseiTypes.length === 0 || kyuseiStars.length === 0) {
  report('result-types.ts', ['六星占術と九星気学のタイプ台帳が空です']);
}

if (errors.length > 0) {
  console.error(`\n記事の検証に失敗しました（${errors.length}件）。\n`);
  console.error(errors.join('\n\n'));
  console.error('\n直し方は CONTENT_GUIDE.md を見てください。');
  process.exit(1);
}

console.log(`\n記事 ${count} 件を確認しました。`);

if (warnings.length > 0) {
  console.warn(`\n注意（ビルドは止めません）: AI記事ルールの目安から外れる記事が ${warnings.length} 件あります。CONTENT_GUIDE.md 11章を見てください。\n`);
  console.warn(warnings.join('\n\n'));
}
