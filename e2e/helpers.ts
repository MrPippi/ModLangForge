import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { Download, Page } from '@playwright/test';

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
