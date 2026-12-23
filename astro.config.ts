import fs from 'node:fs';
import path from 'node:path';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import matter from 'gray-matter';
import { site } from './src/config/site';

/**
 * 記事が1本だけ（または0本）のタグページのパス。検索結果に出したくない薄いページなので、
 * タグページ側で noindex にし、サイトマップからも外す（CONTENT_GUIDE.md 11章）。
 */
function thinTagPaths(): Set<string> {
  const dir = path.join(process.cwd(), 'src/content/articles');
  const counts = new Map<string, number>();
  if (!fs.existsSync(dir)) return new Set();
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.md')) continue;
    let data: Record<string, unknown>;
    try {
      data = matter(fs.readFileSync(path.join(dir, name), 'utf8')).data;
    } catch {
      continue;
    }
    if (data.draft === true || !Array.isArray(data.tags)) continue;
    for (const tag of new Set(data.tags.map((t) => String(t).trim()))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const thin = new Set<string>();
  for (const [tag, n] of counts) if (n <= 1) thin.add(`/tag/${tag}/`);
  return thin;
}

const thinTags = thinTagPaths();

export default defineConfig({
  site: site.url,
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) => {
        if (page.includes('/404') || page.includes('/shindan/')) return false;
        const pathname = decodeURIComponent(new URL(page).pathname);
        return !thinTags.has(pathname);
      },
    }),
  ],
  redirects: {
    '/rokusei/': '/category/rokusei-senjutsu/',
    '/kyusei/': '/category/kyusei-kigaku/',
    '/shindan/': '/',
  },
});
