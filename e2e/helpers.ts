import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { expect, type Download, type Page } from '@playwright/test';

export async function unzipDownload(download: Download): Promise<JSZip> {
  const path = await download.path();
  try {
    return await JSZip.loadAsync(await readFile(path));
  } catch (err) {
    // 下載到的不是 zip（例如伺服器回了錯誤頁）時，訊息要看得出是哪個檔案
    throw new Error(`下載的檔案「${download.suggestedFilename()}」不是有效的 zip：${err instanceof Error ? err.message : String(err)}`, { cause: err });
  }
}

/** 前往頁面並等待所有 Astro island 完成 hydration */
export async function gotoHydrated(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector('astro-island[ssr]') === null);
}

/** 以測試登入端點登入；呼叫前要先開啟本站任一頁面 */
export async function testLogin(page: Page, providerUserId: string, displayName: string): Promise<void> {
  const status = await page.evaluate(async ({ id, name }) => {
    const me = await fetch('/api/v1/me');
    const { data } = (await me.json()) as { data: { csrfToken: string } };
    const res = await fetch('/api/v1/auth/test-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': data.csrfToken },
      body: JSON.stringify({ provider: 'discord', providerUserId: id, username: id, displayName: name }),
    });
    return res.status;
  }, { id: providerUserId, name: displayName });
  expect(status).toBe(200);
}
