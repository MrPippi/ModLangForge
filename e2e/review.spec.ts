import { expect, test } from '@playwright/test';

test('the review board leads to the texts of a mod', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '校對進度' }).click();
  await expect(page).toHaveURL(/\/review\/$/);
  await expect(page.getByRole('heading', { name: '目前進度' })).toBeVisible();
  const queue = page.getByRole('list', { name: '最需要校對的模組' });
  await expect(queue.getByRole('listitem')).toHaveCount(30);
  await queue.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/mods\/[^/]+\/#preview-title$/);
  await expect(page.getByRole('heading', { name: '譯文預覽' })).toBeInViewport();

  await page.goto('/review/');
  await page.getByRole('link', { name: /在模組目錄查看全部/ }).click();
  await expect(page.getByRole('checkbox', { name: /^機器翻譯/ })).toBeChecked();
});

test('translators can look up how a term is translated in other mods', async ({ page }) => {
  await page.goto('/review/');
  await page.getByRole('link', { name: '查用語在其他模組怎麼翻' }).click();
  await expect(page.getByRole('heading', { name: '本站統一用語' })).toBeVisible();
  await expect(page.getByText('Redstone', { exact: true })).toBeVisible();
  const count = page.getByRole('status').filter({ hasText: '個用語' });
  await expect(count).toHaveText(/^[\d,]{3,} 個用語$/);
  await page.getByLabel('搜尋用語').fill('never');
  await expect(page.getByText('Never', { exact: true })).toBeVisible();
  await page.getByText('從不', { exact: true }).click();
  await expect(page.locator('details[open] a[href^="/mods/"]').first()).toBeVisible();

  // 「建議修改」視窗的連結會帶著原文，並直接捲到結果
  await page.goto('/glossary/?q=Never%20gonna%20range#shared-title');
  await expect(page.getByText('Range', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '各模組的譯法' })).toBeInViewport();
});
