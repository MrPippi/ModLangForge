export const PROVIDERS = [
  { id: 'discord', label: 'Discord' },
  { id: 'github', label: 'GitHub' },
] as const;

/** 登入網址；完成後回到目前頁面 */
export function startUrl(provider: string, link: boolean): string {
  const url = new URL(window.location.href);
  url.searchParams.delete('auth_error');
  const params = new URLSearchParams({ returnTo: `${url.pathname}${url.search}` });
  if (link) params.set('link', '1');
  return `/api/v1/auth/${provider}/start?${params.toString()}`;
}
