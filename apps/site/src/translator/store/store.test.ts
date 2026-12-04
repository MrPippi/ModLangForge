import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SKIP_REASONS } from '@mlf/core/patchouli';
import { makeJar, makeJarFile } from '@mlf/core/test/makeJar';
import { t } from '../i18n/zh-TW';
import { clearAll, loadAll } from './persistence';
import { useToasts } from './toastStore';
import { flushPendingSaves, initialWorkspaceState, useWorkspace } from './workspaceStore';

async function jarFile(name: string, modId: string, source: Record<string, string>): Promise<File> {
  return makeJarFile(name, await makeJar({ [`assets/${modId}/lang/en_us.json`]: JSON.stringify(source) }));
}

const ws = () => useWorkspace.getState();

beforeEach(async () => {
  await clearAll();
  useWorkspace.setState(initialWorkspaceState);
  useToasts.setState({ toasts: [] });
});

const GUIDE_PATH = 'assets/alpha/patchouli_books/guide/en_us/entries/intro.json';
const G_NAME = 'guide/entries/intro.json#name';
const G_TEXT = 'guide/entries/intro.json#pages/0/text';

async function guideJarFile(name: string, text: string): Promise<File> {
  return makeJarFile(name, await makeJar({
    'assets/alpha/lang/en_us.json': JSON.stringify({ k: 'v' }),
    [GUIDE_PATH]: JSON.stringify({ name: 'Intro', pages: [{ type: 'patchouli:text', text }] }),
  }));
}

describe('workspace store', () => {
  it('adds new mods, persists them and activates the first', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' }), await jarFile('b.jar', 'beta', { k: 'v' })]);
    expect(ws().mods.map((m) => m.modId)).toEqual(['alpha', 'beta']);
    expect(ws().activeModId).toBe('alpha');
    expect((await loadAll()).map((m) => m.id).sort()).toEqual(['alpha', 'beta']);
  });

  it('queues a conflict when the same modId is loaded again', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' })]);
    await ws().addJars([await jarFile('a2.jar', 'alpha', { k: 'v', k2: 'v2' })]);
    expect(ws().mods).toHaveLength(1);
    expect(ws().pendingConflicts.map((c) => c.jarName)).toEqual(['a2.jar']);
  });

  it('resolves conflict by merge, keeping translations', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' })]);
    ws().editEntry('alpha', 'k', '值');
    await ws().addJars([await jarFile('a2.jar', 'alpha', { k: 'v', k2: 'v2' })]);
    await ws().resolveConflict('alpha', 'merge');
    const mod = ws().mods[0];
    expect(mod?.jarName).toBe('a2.jar');
    expect(mod?.entries.map((e) => [e.key, e.target, e.status])).toEqual([['k', '值', 'translated'], ['k2', '', 'new']]);
    expect(ws().pendingConflicts).toHaveLength(0);
  });

  it('resolves conflict by replace or skip', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' })]);
    ws().editEntry('alpha', 'k', '值');
    await ws().addJars([await jarFile('a2.jar', 'alpha', { k: 'v' })]);
    await ws().resolveConflict('alpha', 'skip');
    expect(ws().mods[0]?.jarName).toBe('a.jar');
    await ws().addJars([await jarFile('a3.jar', 'alpha', { k: 'v' })]);
    await ws().resolveConflict('alpha', 'replace');
    expect(ws().mods[0]?.entries[0]?.target).toBe('');
  });

  it('reports broken jars as toasts and still loads the good ones', async () => {
    const bad = makeJarFile('bad.jar', new TextEncoder().encode('nope'));
    await ws().addJars([bad, await jarFile('a.jar', 'alpha', { k: 'v' })]);
    expect(ws().mods).toHaveLength(1);
    expect(useToasts.getState().toasts.map((x) => x.message)).toEqual([t.errors.notZip('bad.jar')]);
    expect(ws().loading).toBe(false);
  });

  it('saves edits and restores them on init', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' })]);
    ws().editEntry('alpha', 'k', '值');
    await flushPendingSaves();
    useWorkspace.setState(initialWorkspaceState);
    await ws().init();
    expect(ws().mods[0]?.entries[0]?.target).toBe('值');
    expect(ws().persistent).toBe(true);
  });

  it('persists each committed edit immediately without waiting for a flush', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' })]);
    ws().editEntry('alpha', 'k', '立即');
    await vi.waitFor(async () => {
      expect((await loadAll())[0]?.entries[0]?.target).toBe('立即');
    }, { timeout: 200 });
  });

  it('removes a mod from state and storage', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' }), await jarFile('b.jar', 'beta', { k: 'v' })]);
    await ws().removeMod('alpha');
    expect(ws().mods.map((m) => m.id)).toEqual(['beta']);
    expect(ws().activeModId).toBe('beta');
    expect((await loadAll()).map((m) => m.id)).toEqual(['beta']);
  });

  it('clears the workspace', async () => {
    await ws().addJars([await jarFile('a.jar', 'alpha', { k: 'v' })]);
    await ws().clearWorkspace();
    expect(ws().mods).toHaveLength(0);
    expect(ws().activeModId).toBeNull();
    expect(await loadAll()).toHaveLength(0);
  });

  it('builds guide entries, edits them separately and keeps them across merge and reload', async () => {
    await ws().addJars([await guideJarFile('a.jar', 'Hello')]);
    expect(ws().mods[0]?.guide?.entries.map((e) => e.key)).toEqual([G_NAME, G_TEXT]);
    ws().editEntry('alpha', G_NAME, '簡介', 'guide');
    expect(ws().mods[0]?.entries[0]?.target).toBe('');
    await ws().addJars([await guideJarFile('a2.jar', 'Hello again')]);
    await ws().resolveConflict('alpha', 'merge');
    expect(ws().mods[0]?.guide?.entries.map((e) => [e.key, e.target, e.status])).toEqual([
      [G_NAME, '簡介', 'translated'],
      [G_TEXT, '', 'new'],
    ]);
    await flushPendingSaves();
    useWorkspace.setState(initialWorkspaceState);
    await ws().init();
    expect(ws().mods[0]?.guide?.entries[0]?.target).toBe('簡介');
  });

  it('reports skipped guide books through an info toast', async () => {
    const file = makeJarFile('a.jar', await makeJar({
      'assets/alpha/lang/en_us.json': JSON.stringify({ k: 'v' }),
      'assets/alpha/patchouli_books/guide/book.json': JSON.stringify({ i18n: true }),
      'assets/alpha/patchouli_books/guide/en_us/entries/a.json': JSON.stringify({ name: 'A' }),
    }));
    await ws().addJars([await file]);
    expect(useToasts.getState().toasts.map((x) => [x.kind, x.message])).toEqual([
      ['info', t.notices.guideSkipped('a.jar', [{ book: 'guide', reason: SKIP_REASONS.i18n }])],
    ]);
    expect(ws().mods[0]?.guide).toBeUndefined();
  });

  it('reports several skipped books of one jar in a single toast', async () => {
    const file = makeJarFile('b.jar', await makeJar({
      'assets/alpha/lang/en_us.json': JSON.stringify({ k: 'v' }),
      'assets/alpha/patchouli_books/one/book.json': JSON.stringify({ i18n: true }),
      'assets/alpha/patchouli_books/one/en_us/entries/a.json': JSON.stringify({ name: 'A' }),
      'assets/alpha/patchouli_books/two/book.json': JSON.stringify({ i18n: true }),
      'assets/alpha/patchouli_books/two/en_us/entries/a.json': JSON.stringify({ name: 'A' }),
    }));
    await ws().addJars([await file]);
    const toasts = useToasts.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]?.message).toContain('「one」');
    expect(toasts[0]?.message).toContain('「two」');
  });
});
