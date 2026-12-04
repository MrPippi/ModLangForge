import { describe, expect, it } from 'vitest';
import { catalogModpackSchema } from '../modpack/schema';
import { loadQuestDir, questMetaIssues, type QuestDirLoad } from './loadQuests';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = {
  id: 'p', name: 'P', summary: '簡介', authors: ['a'],
  links: { modrinth: 'https://modrinth.com/modpack/p' },
  source: { platform: 'modrinth', projectId: 'AbCd1234', version: '1.0.0', mcVersion: '1.21.1', loader: 'neoforge' },
  mods: [], translation: { status: 'machine', license: 'CC-BY-SA-4.0', source: { name: 't', url: null } }, updatedAt: '2026-10-17',
};
const meta = (ftbquests?: unknown) => catalogModpackSchema.parse({ ...BASE, ...(ftbquests ? { ftbquests } : {}) });
const load = (over: Partial<QuestDirLoad>): QuestDirLoad => ({ present: false, hasEnglish: false, issues: [], ...over });
const SUPPORTED = { status: 'supported', layout: 'single' };

describe('questMetaIssues', () => {
  it('accepts matching combinations', () => {
    expect(questMetaIssues(meta(SUPPORTED), load({ present: true, hasEnglish: true }))).toEqual([]);
    expect(questMetaIssues(meta(), load({}))).toEqual([]);
  });

  it('requires en_us.json when status is supported', () => {
    expect(questMetaIssues(meta(SUPPORTED), load({ present: true }))).toEqual([
      { level: 'error', file: 'ftbquests/en_us.json', message: 'modpack.json 的 ftbquests 為 supported，但沒有 ftbquests/en_us.json' },
    ]);
  });

  it('rejects a folder that status does not allow', () => {
    const old = catalogModpackSchema.parse({ ...BASE, source: { ...BASE.source, mcVersion: '1.20.1', loader: 'forge' }, ftbquests: { status: 'unsupported-version' } });
    expect(questMetaIssues(old, load({ present: true }))[0]?.message).toBe('ftbquests 為 unsupported-version 時不可有 ftbquests/ 資料夾');
    expect(questMetaIssues(meta(), load({ present: true }))[0]?.message).toBe('有 ftbquests/ 資料夾，但 modpack.json 沒有 ftbquests 欄位');
  });
});

describe('loadQuestDir', () => {
  it('reports a missing folder, extra files and invalid keys', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mlf-quests-'));
    try {
      expect(await loadQuestDir(dir, [])).toEqual({ present: false, hasEnglish: false, issues: [] });
      await mkdir(join(dir, 'ftbquests'));
      await writeFile(join(dir, 'ftbquests', 'en_us.json'), JSON.stringify({ bad: 'x' }), 'utf8');
      await writeFile(join(dir, 'ftbquests', 'notes.txt'), 'x', 'utf8');
      const result = await loadQuestDir(dir, []);
      expect(result.present).toBe(true);
      expect(result.hasEnglish).toBe(true);
      expect(result.texts).toBeUndefined();
      expect(result.issues.map((i) => i.file)).toEqual(['ftbquests/notes.txt', 'ftbquests/en_us.json']);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
