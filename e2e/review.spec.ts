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
