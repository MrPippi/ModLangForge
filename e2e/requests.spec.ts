import { expect, test } from '@playwright/test';
import { gotoHydrated, testLogin } from './helpers';

/** 模糊搜尋也不會有結果的名稱 */
const MISSING = 'zzznotamod';

test('visitors reach the wish page from an empty search and log in to wish and vote', async ({ page, browser }) => {
  // 每次執行用新的模組與身分，避免本機 D1 殘留的許願影響結果
  const stamp = Date.now();
  const slug = `e2e-wish-${stamp}`;
  const name = `E2E Mod ${slug}`;

  await gotoHydrated(page, '/');
  await page.getByRole('main').getByLabel('搜尋模組').fill(MISSING);
  // 首頁下方也有同名按鈕；等搜尋結果出現後再點帶有名稱的那一個
  await page.locator(`a[href="/requests/?q=${MISSING}"]`).click();
  await expect(page).toHaveURL(`/requests/?q=${MISSING}`);
  await expect(page.getByRole('link', { name: '用 Discord 登入' })).toBeVisible();
  await expect(page.getByRole('link', { name: /在 Modrinth 搜尋/ })).toHaveAttribute('href', `https://modrinth.com/discover/mods?q=${MISSING}`);

  await testLogin(page, `e2e-wish-a-${stamp}`, 'E2E 許願者');
  await page.reload();
  const field = page.getByLabel('模組頁網址');
  await field.fill('https://modrinth.com/mod/create');
  await page.getByRole('button', { name: '許願', exact: true }).click();
  await expect(page.getByRole('link', { name: '查看模組頁' })).toHaveAttribute('href', '/mods/create/');

  await field.fill(`https://modrinth.com/mod/${slug}`);
  await page.getByRole('button', { name: '許願', exact: true }).click();
  await expect(page.getByRole('button', { name: `投票給 ${name}，目前 1 票` })).toHaveAttribute('aria-pressed', 'true');

  const other = await browser.newContext();
  const visitor = await other.newPage();
  await visitor.goto('/requests/');
  await expect(visitor.getByText(name, { exact: true })).toBeVisible();
  await testLogin(visitor, `e2e-wish-b-${stamp}`, 'E2E 投票者');
  await visitor.reload();
  await visitor.getByRole('button', { name: `投票給 ${name}，目前 1 票` }).click();
  await expect(visitor.getByRole('button', { name: `投票給 ${name}，目前 2 票` })).toHaveAttribute('aria-pressed', 'true');
  await visitor.reload();
  await expect(visitor.getByRole('button', { name: `投票給 ${name}，目前 2 票` })).toBeVisible();
  await other.close();
});
