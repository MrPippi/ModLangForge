import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { buildProject } from '@mlf/core/merge';
import type { DetectedMod } from '@mlf/core';
import { initialWorkspaceState, useWorkspace } from '../store/workspaceStore';
import { Editor } from './Editor';

const detected: DetectedMod = {
  modId: 'alpha', name: 'Alpha', version: '1', jarName: 'a.jar', format: 'json',
  source: { 'item.a': 'Apple %s', 'item.b': 'Banana', 'item.c': 'Cherry' }, order: ['item.a', 'item.b', 'item.c'],
  zhCn: { 'item.b': '香蕉(简)' },
};

const editEntry = vi.fn();

// jsdom 沒有版面：給所有元素固定尺寸，讓虛擬捲動渲染列
vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
  x: 0, y: 0, top: 0, left: 0, bottom: 800, right: 1024, width: 1024, height: 800, toJSON: () => ({}),
} as DOMRect);
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 800 });
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 1024 });

beforeEach(() => {
  editEntry.mockClear();
  useWorkspace.setState({ ...initialWorkspaceState, mods: [buildProject(detected, 1)], activeModId: 'alpha', editEntry });
});

const textareas = () => screen.getAllByRole('textbox', { name: /譯文/ });

describe('Editor / TranslationTable', () => {
  it('renders one row per entry with source text', () => {
    render(<Editor />);
    expect(screen.getByText('Apple %s')).toBeInTheDocument();
    expect(textareas()).toHaveLength(3);
  });

  it('commits on Enter and moves focus to the next row', async () => {
    render(<Editor />);
    await userEvent.type(textareas()[0]!, '蘋果 %s{Enter}');
    expect(editEntry).toHaveBeenCalledWith('alpha', 'item.a', '蘋果 %s');
    await waitFor(() => expect(textareas()[1]).toHaveFocus());
  });

  it('keeps newlines with Shift+Enter and commits on blur', async () => {
    render(<Editor />);
    await userEvent.type(textareas()[1]!, '香{Shift>}{Enter}{/Shift}蕉');
    await userEvent.tab();
    expect(editEntry).toHaveBeenCalledWith('alpha', 'item.b', '香\n蕉');
  });

  it('copies source into target', async () => {
    render(<Editor />);
    await userEvent.click(screen.getAllByRole('button', { name: '複製原文' })[2]!);
    expect(editEntry).toHaveBeenCalledWith('alpha', 'item.c', 'Cherry');
  });

  it('shows format warnings for mismatched placeholders', () => {
    const mod = useWorkspace.getState().mods[0]!;
    const withBad = { ...mod, entries: mod.entries.map((e) => (e.key === 'item.a' ? { ...e, target: '蘋果', status: 'translated' as const } : e)) };
    useWorkspace.setState({ mods: [withBad] });
    render(<Editor />);
    expect(screen.getByText('缺少 %s')).toBeInTheDocument();
  });

  it('filters by status and toggles the zh_cn reference column', async () => {
    render(<Editor />);
    await userEvent.click(screen.getByLabelText('顯示簡體中文參考'));
    expect(screen.getByText('香蕉(简)')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('狀態'), 'translated');
    expect(screen.getByText('沒有符合條件的文字')).toBeInTheDocument();
  });

  it('searches by text', async () => {
    render(<Editor />);
    await userEvent.type(screen.getByPlaceholderText(/搜尋英文或中文/), 'cherry');
    await waitFor(() => expect(textareas()).toHaveLength(1));
  });
});

describe('Editor guide section', () => {
  const guideFiles = {
    'guide/en_us/entries/intro.json': JSON.stringify({ name: 'Intro', pages: [{ type: 'patchouli:text', text: 'Use $(item)Wrench$()' }] }),
  };
  const TEXT_KEY = 'guide/entries/intro.json#pages/0/text';

  beforeEach(() => {
    const project = buildProject({ ...detected, guide: { files: guideFiles, skipped: [] } }, 1);
    useWorkspace.setState({ ...initialWorkspaceState, mods: [project], activeModId: 'alpha', editEntry });
  });

  it('switches to guide entries and commits them to the guide section', async () => {
    render(<Editor />);
    await userEvent.selectOptions(screen.getByLabelText('內容'), 'guide');
    expect(screen.getByText('Use $(item)Wrench$()')).toBeInTheDocument();
    expect(textareas()).toHaveLength(2);
    await userEvent.type(textareas()[1]!, '使用扳手{Enter}');
    expect(editEntry).toHaveBeenCalledWith('alpha', TEXT_KEY, '使用扳手', 'guide');
  });

  it('checks Patchouli format codes on guide rows', async () => {
    const mod = useWorkspace.getState().mods[0]!;
    const guide = {
      ...mod.guide!,
      entries: mod.guide!.entries.map((e) => (e.key === TEXT_KEY ? { ...e, target: '使用扳手', status: 'translated' as const } : e)),
    };
    useWorkspace.setState({ mods: [{ ...mod, guide }] });
    render(<Editor />);
    await userEvent.selectOptions(screen.getByLabelText('內容'), 'guide');
    expect(screen.getByText('缺少 $(item) $()')).toBeInTheDocument();
  });

  it('does not carry a typed draft across sections when a lang key equals a guide key', async () => {
    const lang = buildProject({
      ...detected, source: { [TEXT_KEY]: 'Lang text' }, order: [TEXT_KEY], guide: { files: guideFiles, skipped: [] },
    }, 1);
    useWorkspace.setState({ mods: [lang] });
    render(<Editor />);
    await userEvent.type(textareas()[0]!, '草稿');
    await userEvent.selectOptions(screen.getByLabelText('內容'), 'guide');
    expect(textareas().every((el) => (el as HTMLTextAreaElement).value === '')).toBe(true);
  });

  it('falls back to the lang section when the guide disappears, and stays there when it returns', async () => {
    const mod = useWorkspace.getState().mods[0]!;
    render(<Editor />);
    await userEvent.selectOptions(screen.getByLabelText('內容'), 'guide');
    act(() => useWorkspace.setState({ mods: [{ ...mod, guide: undefined }] }));
    act(() => useWorkspace.setState({ mods: [mod] }));
    expect((screen.getByLabelText('內容') as HTMLSelectElement).value).toBe('lang');
  });

  it('hides the section switch when no mod has a guide', () => {
    useWorkspace.setState({ mods: [buildProject(detected, 1)] });
    render(<Editor />);
    expect(screen.queryByLabelText('內容')).not.toBeInTheDocument();
  });

  it('hides the section switch when every guide entry is obsolete', () => {
    const mod = useWorkspace.getState().mods[0]!;
    const guide = { ...mod.guide!, entries: mod.guide!.entries.map((e) => ({ ...e, status: 'obsolete' as const })) };
    useWorkspace.setState({ mods: [{ ...mod, guide }] });
    render(<Editor />);
    expect(screen.queryByLabelText('內容')).not.toBeInTheDocument();
    expect(textareas()).toHaveLength(3);
  });
});
