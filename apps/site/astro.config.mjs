import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { isSitemapPage, turnstileConfigError } from './src/lib/siteMeta.ts';
import { modLastmod, modUpdatedDates } from './src/lib/sitemapLastmod.ts';

const SITE_URL = process.env.SITE_URL ?? 'https://modlangforge.com';

const configError = turnstileConfigError(process.env);
if (configError) throw new Error(configError);

const updatedDates = modUpdatedDates(process.env.MLF_DATA_DIR ?? fileURLToPath(new URL('../../data', import.meta.url)));

/** 模組頁以翻譯資料的更新日期作為 lastmod */
function withLastmod(item) {
  const lastmod = modLastmod(item.url, updatedDates);
  return lastmod ? { ...item, lastmod: new Date(lastmod).toISOString() } : item;
}

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [
    // React 18 的串流輸出會在 2048 位元組邊界插入 NUL 字元（曾出現在 /mods 的「翻譯完成度」標籤），改用一次輸出
    react({ experimentalDisableStreaming: true }),
    sitemap({ filter: (page) => isSitemapPage(page), serialize: withLastmod }),
  ],
  vite: { plugins: [tailwindcss()] },
  security: {
    // 以雜湊放行 Astro 產生的內嵌腳本；Pagefind 需要 wasm-unsafe-eval，React 的 style 屬性需要 style-src-attr；Turnstile 需放行 challenges.cloudflare.com
    csp: {
      scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'", 'https://challenges.cloudflare.com'] },
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
      directives: ['frame-src https://challenges.cloudflare.com'],
    },
  },
});
