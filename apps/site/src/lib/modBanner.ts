/** 模組橫幅網址的格式；本檔不可匯入 node 模組，供 client island 使用 */
export const MOD_BANNER_PATTERN = /^\/mod-banners\/[a-z0-9_.-]+\.webp$/;

/** 卡片用的小圖（640 寬，與大圖同名，由 banners:fetch 一併產生） */
export function smallBannerUrl(url: string): string {
  return url.replace('/mod-banners/', '/mod-banners/small/');
}

/** 有橫幅且未被停用才回傳本站網址（橫幅由工具下載到 public/mod-banners） */
export function modBannerUrl(modId: string, available: ReadonlySet<string>, disabled: ReadonlySet<string> = new Set()): string | null {
  return available.has(modId) && !disabled.has(modId) ? `/mod-banners/${modId}.webp` : null;
}
