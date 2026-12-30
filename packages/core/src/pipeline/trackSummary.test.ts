import { describe, expect, it } from 'vitest';
import { fromModrinthVersion, hasWrites, type PlatformBuild, renderTrackSummary, type TrackReport } from './index';

const ver = (num: string): PlatformBuild => fromModrinthVersion({ id: num, version_number: num, game_versions: [], loaders: [], date_published: '', files: [] });

const report: TrackReport = {
  entries: [
    { modId: 'create', target: { kind: 'update', mcVersion: '1.21.1', loader: 'neoforge', version: ver('6.0.7'), previous: '6.0.6' },
      result: { kind: 'written', addedKeys: 12, reusedKeys: 0, conflicts: [], replaced: [{ modVersion: '6.0.6', mcVersion: '1.21.1', loader: 'neoforge', missingKeys: [] }] } },
    { modId: 'jei', target: { kind: 'add', mcVersion: '1.21.4', loader: 'fabric', version: ver('19.0') },
      result: { kind: 'written', addedKeys: 0, reusedKeys: 0, conflicts: [], replaced: [] } },
    { modId: 'balm', target: { kind: 'add', mcVersion: '1.21.4', loader: 'forge', version: ver('21.0') },
      result: { kind: 'written', addedKeys: 0, reusedKeys: 0, replaced: [], conflicts: [{ key: 'a.b', existing: '%s', incoming: '%d', formatChanged: true }, { key: 'c.d', existing: 'A', incoming: 'B', formatChanged: false }] } },
    { modId: 'moonlight', target: { kind: 'add', mcVersion: '1.20.1', loader: 'forge', version: ver('2.0') },
      result: { kind: 'error', message: 'HTTP 503' } },
  ],
  skipped: [{ modId: 'examplelegacy', reason: '使用 .lang 語言檔，不支援自動追蹤' }],
  deferred: 7,
};

describe('renderTrackSummary', () => {
  const md = renderTrackSummary(report);

  it('summarises counts', () => {
    expect(md).toContain('- 更新已收錄組合：1 組');
    expect(md).toContain('- 新增組合：2 組');
    expect(md).toContain('- 新增英文 key：12 個');
    expect(md).toContain('- 有格式碼衝突：1 組（只略過衝突的文字）');
    expect(md).toContain('- 錯誤：1 組');
    expect(md).toContain('- 超過上限、留到下次：7 組');
  });

  it('lists written, conflicting, failed and skipped items', () => {
    expect(md).toContain('| create | 1.21.1 NeoForge | 6.0.6 → 6.0.7 | 12 | 0 |');
    expect(md).toContain('| jei | 1.21.4 Fabric | 19.0（新增） | 0 | 0 |');
    expect(md).toContain('- balm 1.21.4 Forge 21.0：`a.b`');
    expect(md).toContain('- moonlight 1.20.1 Forge 2.0：HTTP 503');
    expect(md).toContain('- examplelegacy：使用 .lang 語言檔，不支援自動追蹤');
  });

  it('lists mods whose new keys still need translating, summed per mod', () => {
    const twice = { ...report, entries: [...report.entries, { ...report.entries[0]!, result: { kind: 'written' as const, addedKeys: 5, reusedKeys: 2, conflicts: [], replaced: [] } }] };
    const text = renderTrackSummary(twice);
    expect(text).toContain('## 需要補翻譯');
    expect(text).toContain('- create：15 個新 key');
    expect(text).toContain('其中 2 個英文與既有 key 相同，已沿用譯文');
    expect(text).not.toContain('- jei：');
  });

  it('says when the previous build was kept because some keys exist only there', () => {
    const kept = { ...report, entries: [{ ...report.entries[0]!, result: { kind: 'written' as const, addedKeys: 0, reusedKeys: 0, conflicts: [], replaced: [] } }] };
    expect(renderTrackSummary(kept)).toContain('| create | 1.21.1 NeoForge | 6.0.7（新增一列，保留 6.0.6：部分 key 只在舊版） | 0 | 0 |');
    const unrecorded = { ...report, entries: [{ ...kept.entries[0]!, target: { kind: 'update' as const, mcVersion: '1.21.1', loader: 'neoforge' as const, version: ver('6.0.7') } }] };
    expect(renderTrackSummary(unrecorded)).toContain('6.0.7（新增一列，保留未記錄版本的舊列：部分 key 只在舊版）');
  });

  it('lists reviewed mods downgraded to partial once, only when there are any', () => {
    const downgraded = { kind: 'written' as const, addedKeys: 3, reusedKeys: 1, conflicts: [], replaced: [], statusDowngraded: true as const };
    const twice = { ...report, entries: [...report.entries, { ...report.entries[0]!, result: downgraded }, { ...report.entries[1]!, modId: 'create', result: downgraded }] };
    const text = renderTrackSummary(twice);
    expect(text).toContain('## 校對狀態調降');
    expect(text.split('- create：已校對 → 部分校對（新 key 尚未翻譯或沿用的譯文未經人工確認）').length - 1).toBe(1);
    expect(md).not.toContain('校對狀態調降');
  });

  it('counts combinations whose jar was not read, only when there are any', () => {
    expect(renderTrackSummary({ ...report, unread: 3 })).toContain('- 尚未讀到 jar、先當成需要全部文字：3 組');
    expect(md).not.toContain('尚未讀到 jar');
  });

  it('never contains session links', () => {
    expect(md).not.toMatch(/claude\.ai|Claude-Session/);
  });
});

describe('hasWrites', () => {
  it('is true only when something was written', () => {
    expect(hasWrites(report)).toBe(true);
    expect(hasWrites({ ...report, entries: report.entries.filter((e) => e.result.kind !== 'written') })).toBe(false);
  });
});
