/**
 * サイト名と公開URLはここだけを変える。
 * 記事のカテゴリは src/data/categories.ts。
 */
export const site = {
  name: 'koi-media',
  tagline: '恋愛と占いのメディア',
  description:
    '四柱推命、六星占術、九星気学、星座、タロット、数秘術、動物占い、夢占い、血液型。恋愛の傾向とタイミングを、占術ごとに読み解くウェブメディアです。',
  /** 末尾スラッシュなし。canonical、OGP、サイトマップ、RSS、robots.txt がこれを使う。 */
  url: 'https://koi-love.net',
  locale: 'ja_JP',
  postsPerPage: 6,
  editorName: 'koi-media編集部',
  /** お問い合わせ先メールアドレス。お問い合わせ・プライバシーポリシー・サイトについて・フッターが使う。 */
  contactEmail: 'info@koi-love.net',
  defaultOgImage: '/og-default.webp',
  /** GA4 Measurement ID。本番ビルドの共通レイアウトだけが読み込む。 */
  gaMeasurementId: 'G-3N657LSB8J',
} as const;
