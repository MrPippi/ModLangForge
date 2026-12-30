import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { catalogModSchema, keysNotNeededFor } from '../packages/core/src/catalog';
import { makeJar } from '../packages/core/src/test/makeJar';
import { gotoHydrated, unzipDownload } from './helpers';

/** 讀取翻譯工具存在 IndexedDB 的譯文 */
function storedTarget(page: Page, modId: string, key: string): Promise<string | null> {
  return page.evaluate(
    ([id, k]) =>
      new Promise<string | null>((resolve) => {
        const open = indexedDB.open('modlangforge');
        open.onerror = () => resolve(null);
        open.onsuccess = () => {
          const get = open.result.transaction('projects').objectStore('projects').get(id);
          get.onerror = () => resolve(null);
          get.onsuccess = () => {
            const entries = (get.result?.entries ?? []) as { key: string; target: string }[];
            resolve(entries.find((e) => e.key === k)?.target ?? null);
            open.result.close();
          };
        };
      }),
    [modId, key] as const,
  );
}

async function search(page: Page, query: string): Promise<void> {
  await gotoHydrated(page, '/');
  await page.getByLabel('搜尋模組').fill(query);
}

test.describe('search', () => {
  for (const query of ['Create', 'create', '機械動力']) {
    test(`finds Create by "${query}"`, async ({ page }) => {
      await search(page, query);
      await expect(page.getByRole('link', { name: /^Create \d+%$/ })).toBeVisible();
    });
  }

  test('offers the translate entry when nothing matches', async ({ page }) => {
    await search(page, 'zzznotamod');
    await expect(page.getByText('找不到「zzznotamod」的翻譯')).toBeVisible();
    await page.getByRole('link', { name: '自己動手翻' }).click();
    await expect(page).toHaveURL(/\/translate\/?$/);
  });
});

test.describe('mods catalog', () => {
  test('filters by status and sorts by recent update', async ({ page }) => {
    await gotoHydrated(page, '/mods/');
    const { mods } = (await (await page.request.get('/api/v1/index.json')).json()) as { mods: { name: string; status: string; updatedAt: string }[] };
    // 每個狀態有幾個模組會隨翻譯資料改變（例如追蹤到新 key 時「已校對」會降為「部分校對」），所以依目錄資料挑模組最少的狀態來篩選
    const statuses = [['partial', '部分校對'], ['reviewed', '已校對'], ['builtin', '模組內建繁中'], ['machine', '機器翻譯']] as const;
    const { label, expected } = statuses
      .map(([status, text]) => ({ label: text, expected: mods.filter((m) => m.status === status) }))
      .filter((s) => s.expected.length > 0)
      .reduce((a, b) => (b.expected.length < a.expected.length ? b : a));
    expect(expected.length).toBeLessThan(mods.length);
    const checkbox = page.getByRole('checkbox', { name: `${label} ${expected.length}`, exact: true });
    await expect(checkbox).toBeEnabled();
    const items = page.getByRole('list', { name: '模組清單' }).getByRole('listitem');

    await checkbox.check();
    await expect(page.getByText(`共 ${expected.length} 個模組`)).toBeVisible();
    await expect(items).toHaveCount(expected.length);
    for (const { name } of expected) await expect(items.filter({ hasText: name })).not.toHaveCount(0);

    await checkbox.uncheck();
    await page.getByLabel('排序').selectOption('updated');
    // 清單分批載入，捲到底直到全部項目都出現，才檢查最舊的模組
    const total = Number((await page.getByText(/共 \d+ 個模組/).textContent())?.match(/\d+/)?.[0]);
    await expect(async () => {
      await items.last().scrollIntoViewIfNeeded();
      await expect(items).toHaveCount(total, { timeout: 1000 });
    }).toPass();
    const oldest = mods.reduce((a, b) => (b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name)) < 0 ? b : a);
    await expect(items.last()).toContainText(oldest.name);
  });
});

test('catalog finds mods by Chinese nickname and restores the filters on back', async ({ page }) => {
  await gotoHydrated(page, '/mods/');
  const query = page.getByLabel('在模組目錄中搜尋');
  await expect(query).toBeEnabled();
  await query.fill('機械動力');
  const items = page.getByRole('list', { name: '模組清單' }).getByRole('listitem');
  await expect(items.first()).toContainText('Create');
  await expect(page).toHaveURL(/\?q=/);
  await items.first().getByRole('link').first().click();
  await expect(page).toHaveURL(/\/mods\/[^/?]+\/?$/);
  await page.goBack();
  await expect(query).toHaveValue('機械動力');
  await expect(items.first()).toContainText('Create');
});

test('mods are added to the merged pack from the catalog and a modpack page', async ({ page }) => {
  await gotoHydrated(page, '/mods/');
  const item = page.getByRole('list', { name: '模組清單' }).getByRole('listitem').first();
  const add = item.getByRole('button', { name: /加入合併資源包/ });
  await add.click();
  await expect(add).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/\/mods\/$/);
  await add.click();
  await expect(add).toHaveAttribute('aria-pressed', 'false');
  // 卡片其他地方仍會進模組頁
  await item.click({ position: { x: 20, y: 20 } });
  await expect(page).toHaveURL(/\/mods\/[^/]+\/$/);

  await gotoHydrated(page, '/modpacks/example-pack/');
  await page.getByRole('button', { name: /^把 \d+ 個加入合併資源包$/ }).click();
  await page.getByRole('link', { name: '前往合併資源包' }).click();
  await expect(page.getByRole('heading', { name: /已選/ }).first()).toBeVisible();
});

test('the chosen Minecraft version carries over to other mods, and downloading shows how to install', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  await page.getByLabel('Minecraft 版本').selectOption('1.20.1');
  await gotoHydrated(page, '/mods/jei/');
  await expect(page.getByLabel('Minecraft 版本')).toHaveValue('1.20.1');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /下載資源包/ }).click()]);
  expect(download.suggestedFilename()).toBe('jei-zh_tw-1.20.1.zip');
  await expect(page.getByText('下載完成，接下來')).toBeVisible();
  await page.getByText('遊戲裡還是英文？').click();
  await expect(page.getByText(/你下載的是 1\.20\.1 用的資源包/)).toBeVisible();
});

test('mod page shows compact progress text and an accessible progress line', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  const download = page.getByRole('region', { name: '下載繁中資源包' });
  await expect(download.getByText(/翻譯 \d+%|完整翻譯/).first()).toBeVisible();
  await expect(download.getByText(/已翻譯 [\d,]+ \/ [\d,]+ 條/)).toBeVisible();
  const bar = download.getByRole('progressbar', { name: '翻譯完成度' });
  await expect(bar).toHaveAttribute('aria-valuenow', /^\d+$/);
});

test('mod page joins the version select and download button into one control', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  const select = await page.getByLabel('Minecraft 版本').boundingBox();
  const button = await page.getByRole('button', { name: '下載資源包' }).boundingBox();
  expect(select && button).toBeTruthy();
  expect(Math.abs(select!.height - button!.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(select!.y - button!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(select!.x + select!.width - button!.x)).toBeLessThanOrEqual(1);
});

test('mod page downloads a working resource pack', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  await expect(page).toHaveTitle('Create 繁體中文翻譯下載 | ModLangForge');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /下載資源包/ }).click()]);
  expect(download.suggestedFilename()).toBe('create-zh_tw-1.21.1.zip');
  const zip = await unzipDownload(download);
  const lang = JSON.parse((await zip.file('assets/create/lang/zh_tw.json')?.async('string')) ?? '{}');
  expect(lang['block.create.cogwheel']).toBe('齒輪');
  expect(JSON.parse((await zip.file('pack.mcmeta')?.async('string')) ?? '{}').pack.pack_format).toBe(34);
});

test('partial built-in mod page explains that only missing keys are shipped', async ({ page }) => {
  await gotoHydrated(page, '/mods/modmenu/');
  await expect(page.getByText(/這個模組最新版本身已有約 \d+% 的繁中翻譯/)).toBeVisible();
  await expect(page.getByText('這份翻譯是機器自動翻的，還沒有人檢查過，看到不通順的地方歡迎幫忙修正。')).toBeVisible();
});

test('importing a mods folder adds every translated mod to the merged pack', async ({ page }, testInfo) => {
  const folder = testInfo.outputPath('mods');
  await mkdir(folder, { recursive: true });
  const jar = (id: string) => makeJar({ 'fabric.mod.json': JSON.stringify({ id, name: `Mod ${id}` }), [`assets/${id}/lang/en_us.json`]: '{}' });
  for (const id of ['create', 'jei', 'zzznotamod']) await writeFile(join(folder, `${id}-1.20.1.jar`), await jar(id));
  await writeFile(join(folder, 'readme.txt'), 'x');

  await page.goto('/pack/');
  await page.getByLabel('選擇 mods 資料夾').setInputFiles(folder);
  await expect(page.getByText('還沒收錄（1）')).toBeVisible();
  await page.getByRole('button', { name: '把 2 個加入合併資源包' }).click();
  await expect(page.getByText('已選 2 個模組')).toBeVisible();
  await expect(page.getByLabel('Minecraft 版本')).toHaveValue('1.20.1');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /下載合併資源包/ }).click()]);
  const zip = await unzipDownload(download);
  expect(zip.file('assets/create/lang/zh_tw.json')).not.toBeNull();
  expect(zip.file('assets/jei/lang/zh_tw.json')).not.toBeNull();
});

test('importing a modpack file adds its translated mods without installing it', async ({ page }, testInfo) => {
  const { modrinthIds } = (await (await page.request.get('/api/v1/projects.json')).json()) as { modrinthIds: Record<string, string> };
  const idOf = (modId: string) => Object.entries(modrinthIds).find(([, m]) => m === modId)![0];
  const files = [['create', idOf('create')], ['jei', idOf('jei')], ['zzznotamod', 'ZzzNotAMod']]
    .map(([name, id]) => ({ path: `mods/${name}-1.0.jar`, downloads: [`https://cdn.modrinth.com/data/${id}/versions/1/${name}.jar`] }));
  const file = testInfo.outputPath('pack.mrpack');
  await writeFile(file, await makeJar({ 'modrinth.index.json': JSON.stringify({ dependencies: { minecraft: '1.20.1' }, files }) }));

  await page.goto('/pack/');
  await page.getByLabel('選擇整合包檔').setInputFiles(file);
  await expect(page.getByText('這個整合包是 Minecraft 1.20.1，已經先選好這個版本。')).toBeVisible();
  await page.getByRole('button', { name: '把 2 個加入合併資源包' }).click();
  await expect(page.getByLabel('Minecraft 版本')).toHaveValue('1.20.1');
  await page.getByText('還沒收錄（1）').click();
  await expect(page.getByRole('link', { name: /zzznotamod/ })).toHaveAttribute('href', '/requests/?url=https%3A%2F%2Fmodrinth.com%2Fmod%2FZzzNotAMod');
});

test('a downloaded pack with new translations is offered again', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  await page.getByLabel('Minecraft 版本').selectOption('1.20.1');
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /下載資源包/ }).click()]);
  await expect(page.getByText('下載完成，接下來')).toBeVisible();
  await page.goto('/');
  await page.waitForResponse('**/api/v1/revisions.json');
  await expect(page.getByText(/個資源包有新翻譯/)).toHaveCount(0);

  // 把紀錄改成較舊的指紋，等同下載之後譯文有更新
  await page.evaluate(() => {
    const log = JSON.parse(localStorage.getItem('mlf.downloads.v1') ?? '[]') as { mods: { revision: unknown }[] }[];
    const old = log.map((r) => ({ ...r, mods: r.mods.map((m) => ({ ...m, revision: { all: 'old', used: 'old' } })) }));
    localStorage.setItem('mlf.downloads.v1', JSON.stringify(old));
  });
  await page.reload();
  await expect(page.getByText('你下載過的 1 個資源包有新翻譯。')).toBeVisible();
  await page.getByRole('link', { name: '查看並重新下載' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '重新下載 Create' }).click()]);
  expect(download.suggestedFilename()).toBe('create-zh_tw-1.20.1.zip');
  await expect(page.getByText(/已重新下載 create-zh_tw-1\.20\.1\.zip/)).toBeVisible();
  await gotoHydrated(page, '/mods/create/');
  await expect(page.getByText(/之後有新翻譯/)).toHaveCount(0);
});

test('merged pack combines selected mods', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  await page.getByRole('button', { name: /加入合併資源包/ }).click();
  await gotoHydrated(page, '/mods/jei/');
  await page.getByRole('button', { name: /加入合併資源包/ }).click();
  await gotoHydrated(page, '/pack/');
  // 預設版本取決於兩個模組共同支援的版本，追蹤到新版本時會變；這裡固定選 1.20.1
  await page.getByLabel('Minecraft 版本').selectOption('1.20.1');
  await expect(page.getByLabel('Minecraft 版本')).toHaveValue('1.20.1');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下載合併資源包（2 個模組）' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('ModLangForge-zh_tw-1.20.1.zip');
  const zip = await unzipDownload(download);
  expect(zip.file('assets/create/lang/zh_tw.json')).not.toBeNull();
  const jei = JSON.parse((await zip.file('assets/jei/lang/zh_tw.json')?.async('string')) ?? '{}');
  expect(jei['jei.tooltip.config']).toBe('JEI 設定');
  // 期望值從 repo 資料推導：只放有繁中的 key（未翻譯的由遊戲退回模組自己的文字）；1.20.1 用不到或模組內建已翻的 key 不放（避免站內發佈改動資料後測試失效）
  const en = JSON.parse(await readFile('data/mods/jei/en_us.json', 'utf8')) as Record<string, string>;
  const zh = JSON.parse(await readFile('data/mods/jei/zh_tw.json', 'utf8')) as Record<string, string>;
  const skip = keysNotNeededFor(catalogModSchema.parse(JSON.parse(await readFile('data/mods/jei/mod.json', 'utf8'))), '1.20.1');
  const expected = Object.fromEntries(Object.keys(en).filter((k) => !skip.has(k) && Object.hasOwn(zh, k) && zh[k] !== '').map((k) => [k, zh[k]]));
  expect(jei).toEqual(expected);
});

test('merged pack for 26.3 writes min_format and max_format', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  await page.getByRole('button', { name: /加入合併資源包/ }).click();
  await gotoHydrated(page, '/pack/');
  await page.getByLabel('Minecraft 版本').selectOption('26.3');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下載合併資源包（1 個模組）' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('create-zh_tw-26.3.zip');
  const zip = await unzipDownload(download);
  expect(zip.file('assets/create/lang/zh_tw.json')).not.toBeNull();
  const meta = JSON.parse((await zip.file('pack.mcmeta')?.async('string')) ?? '{}');
  expect(meta.pack).toMatchObject({ min_format: [97, 1], max_format: [97, 1] });
  expect(meta.pack).not.toHaveProperty('pack_format');
});

test('translator accepts an uploaded jar and shows its entries', async ({ page }) => {
  const jar = await makeJar({
    'assets/e2emod/lang/en_us.json': JSON.stringify({ 'item.e2emod.gem': 'Shiny Gem' }),
    'fabric.mod.json': JSON.stringify({ id: 'e2emod', name: 'E2E Mod', version: '1.0.0' }),
  });
  await gotoHydrated(page, '/translate/');
  await page.getByLabel('把模組 .jar 檔拖到這裡，或點一下選擇檔案').setInputFiles({
    name: 'e2emod.jar', mimeType: 'application/java-archive', buffer: Buffer.from(jar),
  });
  await expect(page.getByText('Shiny Gem')).toBeVisible();
  await page.getByRole('textbox', { name: /item.e2emod.gem/ }).fill('閃亮寶石');
  await page.keyboard.press('Enter');
  await expect.poll(() => storedTarget(page, 'e2emod', 'item.e2emod.gem')).toBe('閃亮寶石');
  await page.reload();
  await expect(page.getByRole('textbox', { name: /item.e2emod.gem/ })).toHaveValue('閃亮寶石');
});

test('translator shows glossary hints and flags unused terms', async ({ page }) => {
  const jar = await makeJar({
    'assets/glossmod/lang/en_us.json': JSON.stringify({ 'item.glossmod.dust': 'Redstone Dust' }),
    'fabric.mod.json': JSON.stringify({ id: 'glossmod', name: 'Gloss Mod', version: '1.0.0' }),
  });
  await gotoHydrated(page, '/translate/');
  await page.getByLabel('把模組 .jar 檔拖到這裡，或點一下選擇檔案').setInputFiles({
    name: 'glossmod.jar', mimeType: 'application/java-archive', buffer: Buffer.from(jar),
  });
  await expect(page.getByText('Redstone→紅石')).toBeVisible();
  const box = page.getByRole('textbox', { name: /item.glossmod.dust/ });
  await box.fill('紅色粉末');
  await expect(page.locator('[data-missing]')).toContainText('Redstone→紅石');
  await box.fill('紅石粉');
  await expect(page.locator('[data-missing]')).toHaveCount(0);
});

test('translator translates a Patchouli guide and exports it in the resource pack', async ({ page }) => {
  const jar = await makeJar({
    'assets/guidemod/lang/en_us.json': JSON.stringify({ 'item.guidemod.book': 'Guide Book' }),
    'data/guidemod/patchouli_books/guide/book.json': JSON.stringify({ name: 'item.guidemod.book', use_resource_pack: true }),
    'assets/guidemod/patchouli_books/guide/en_us/entries/intro.json': JSON.stringify({
      name: 'Introduction', category: 'guidemod:basics',
      pages: [{ type: 'patchouli:text', text: 'Welcome to $(item)Guide Mod$().' }],
    }),
    'fabric.mod.json': JSON.stringify({ id: 'guidemod', name: 'Guide Mod', version: '1.0.0' }),
  });
  await gotoHydrated(page, '/translate/');
  await page.getByLabel('把模組 .jar 檔拖到這裡，或點一下選擇檔案').setInputFiles({
    name: 'guidemod.jar', mimeType: 'application/java-archive', buffer: Buffer.from(jar),
  });
  await expect(page.getByText('Guide Book')).toBeVisible();
  await page.getByLabel('內容', { exact: true }).selectOption('guide');
  await expect(page.getByText('Welcome to $(item)Guide Mod$().')).toBeVisible();
  await page.getByRole('textbox', { name: /guide\/entries\/intro\.json#pages\/0\/text/ }).fill('歡迎使用$(item)指南模組$()。');
  await page.keyboard.press('Enter');

  await page.getByRole('button', { name: '下載', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '下載翻譯' });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: '下載', exact: true }).click(),
  ]);
  const zip = await unzipDownload(download);
  const entry = JSON.parse((await zip.file('assets/guidemod/patchouli_books/guide/zh_tw/entries/intro.json')?.async('string')) ?? '{}');
  expect(entry.pages[0].text).toBe('歡迎使用$(item)指南模組$()。');
  expect(entry.name).toBe('Introduction');
  expect(entry.category).toBe('guidemod:basics');
  const lang = JSON.parse((await zip.file('assets/guidemod/lang/zh_tw.json')?.async('string')) ?? '{}');
  expect(lang['item.guidemod.book']).toBe('Guide Book');
});

test('pages run under a hash-based CSP without violations', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  for (const url of ['/', '/mods/create/', '/pack/', '/translate/', '/modpacks/', '/modpacks/example-pack/', '/modpacks/example-quests/']) {
    await gotoHydrated(page, url);
    const csp = await page.locator('meta[http-equiv="content-security-policy"]').getAttribute('content');
    expect(csp).toMatch(/script-src [^;]*'sha(256|384|512)-/);
    expect(csp).not.toMatch(/script-src [^;]*'unsafe-inline'/);
  }
  await search(page, 'Create');
  await expect(page.getByRole('link', { name: /^Create \d+%$/ })).toBeVisible();
  expect(violations).toEqual([]);
});

test.describe('changelog', () => {
  test('opens from the footer and lists site and translation updates', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: '更新日誌' }).click();
    await expect(page).toHaveURL(/\/changelog\/$/);
    await expect(page.getByRole('heading', { level: 1, name: '更新日誌' })).toBeVisible();
    await expect(page.getByText('網站功能').first()).toBeVisible();
    await expect(page.getByText('翻譯更新').first()).toBeVisible();
  });
});

test('structured data matches the breadcrumbs and passes CSP', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  for (const [url, type] of [['/', 'WebSite'], ['/mods/create/', 'BreadcrumbList'], ['/modpacks/example-pack/', 'BreadcrumbList']] as const) {
    await gotoHydrated(page, url);
    const raw = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(raw ?? '{}')['@type']).toBe(type);
  }
  expect(violations).toEqual([]);
});

test('dialog locks background scroll and restores focus to its opener', async ({ page }) => {
  await gotoHydrated(page, '/mods/create/');
  const opener = page.getByRole('button', { name: '搜尋這個模組的所有文字' });
  const overflow = () => page.evaluate(() => getComputedStyle(document.documentElement).overflowY);
  for (let round = 0; round < 2; round += 1) {
    await opener.click();
    await expect(page.getByRole('textbox', { name: '搜尋文字' })).toBeFocused();
    expect(await overflow()).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    expect(await overflow()).not.toBe('hidden');
  }
});

test('mobile: anchors clear the header and the more menu closes when focus leaves', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await gotoHydrated(page, '/about/#takedown');
  const header = await page.locator('header').boundingBox();
  await expect.poll(async () => (await page.locator('#takedown').boundingBox())?.y ?? 0).toBeGreaterThanOrEqual(header?.height ?? 0);

  const more = page.locator('#mobile-more');
  await more.locator('summary').click();
  await expect(more).toHaveAttribute('open', '');
  await page.getByRole('link', { name: '跳到主要內容' }).focus();
  await expect(more).not.toHaveAttribute('open', '');
});
