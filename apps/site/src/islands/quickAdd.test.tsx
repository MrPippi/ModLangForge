import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModCard } from '../components/ModCard';
import { ModRow } from '../components/ModRow';
import type { ModSummary } from '../lib/summary';
import AddModpackMods from './AddModpackMods';
import { useCart } from './cartStore';
import { readGameVersion } from './gameVersion';

const mod: ModSummary = {
  modId: 'demo', name: 'Demo', nameZh: null, aliases: [], summary: 's', mcVersions: ['1.20.1'], loaders: ['forge'], status: 'partial', percent: 50,
  total: 2, updatedAt: '2026-10-15', icon: null, hasGuide: false, translated: 1, banner: null, downloads: null, builtinPercent: null,
};
const items = () => useCart.getState().items;
const start = (ids: string[] = []) => act(() => { localStorage.setItem('mlf.cart.v1', JSON.stringify(ids)); useCart.getState().hydrate(); });

describe.each([['ModCard', ModCard], ['ModRow', ModRow]] as const)('%s quick add', (_name, Component) => {
  it('adds and removes the mod without nesting the button in the link', async () => {
    start(['jei']);
    render(<Component mod={mod} />);
    const button = screen.getByRole('button', { name: '把 Demo 加入合併資源包' });
    expect(button.closest('a')).toBeNull();
    expect(screen.getByRole('link', { name: 'Demo' })).toHaveAttribute('href', '/mods/demo/');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(items()).toEqual(['jei', 'demo']);
    await userEvent.click(button);
    expect(items()).toEqual(['jei']);
  });

  it('has no button for mods that already ship zh_tw', () => {
    render(<Component mod={{ ...mod, status: 'builtin' }} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('stays disabled until the saved list is loaded', () => {
    act(() => useCart.setState({ items: [], hydrated: false }));
    render(<Component mod={mod} />);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});

describe('AddModpackMods', () => {
  it('adds the missing mods once and remembers the Minecraft version', async () => {
    start(['create', 'other']);
    render(<AddModpackMods modIds={['create', 'jei', 'balm']} mcVersion="1.21.1" hasOwnText />);
    expect(screen.getByText(/整合包自己的文字和 FTB 任務不包含在內/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '把 2 個加入合併資源包' }));
    expect(items()).toEqual(['create', 'other', 'jei', 'balm']);
    expect(readGameVersion()).toBe('1.21.1');
    expect(screen.getByRole('status')).toHaveTextContent('已把 2 個模組加入合併資源包。');
    expect(screen.getByRole('link', { name: '前往合併資源包' })).toHaveAttribute('href', '/pack/');
  });

  it('says so when every mod is already added', () => {
    start(['create']);
    render(<AddModpackMods modIds={['create']} mcVersion="1.21.1" hasOwnText={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('都已加入合併資源包');
    expect(screen.queryByText(/FTB/)).not.toBeInTheDocument();
  });
});
