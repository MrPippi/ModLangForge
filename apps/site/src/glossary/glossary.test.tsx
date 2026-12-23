import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SharedTerm } from '@mlf/core/glossary';
import { glossaryUrl } from '../lib/config';
import { buildTermsBody, searchTerms } from '../lib/terms';
import TermsBrowser from './TermsBrowser';

const term = (en: string, ...variants: [string, string[]][]): SharedTerm => ({
  en, modCount: new Set(variants.flatMap(([, ids]) => ids)).size, variants: variants.map(([zh, modIds]) => ({ zh, modIds })),
});
const terms = [
  term('Enabled', ['已啟用', ['a', 'b']], ['啟用', ['c']]),
  term('Copper Ingot', ['銅錠', ['a', 'b']]),
  term('Copper', ['銅', ['a', 'c']]),
  term('On', ['開', ['a', 'b']]),
];
const body = buildTermsBody(terms, new Map([['a', 'Alpha'], ['b', 'Beta'], ['z', 'Unused']]));
const names = (list: readonly SharedTerm[]) => list.map((t) => t.en);

beforeEach(() => window.history.replaceState(null, '', '/glossary/'));

describe('terms', () => {
  it('names only the mods in use, falling back to the id', () => {
    expect(body.mods).toEqual({ a: 'Alpha', b: 'Beta', c: 'c' });
  });

  it('searches English and Chinese, exact matches first', () => {
    expect(names(searchTerms(terms, ' copper '))).toEqual(['Copper', 'Copper Ingot']);
    expect(names(searchTerms(terms, '啟用'))).toEqual(['Enabled']);
    expect(searchTerms(terms, '')).toBe(terms);
    expect(searchTerms(terms, 'zzz')).toEqual([]);
  });

  it('lists the terms inside a sentence, longest match only and without tiny words', () => {
    expect(names(searchTerms(terms, 'Put a Copper Ingot on the enabled slot'))).toEqual(['Copper Ingot', 'Enabled']);
  });

  it('builds links with the text to look up', () => {
    expect(glossaryUrl()).toBe('/glossary/');
    expect(() => glossaryUrl('😀'.repeat(400))).not.toThrow();
    expect(() => glossaryUrl(`a${'😀'.repeat(400)}`)).not.toThrow();
    expect(glossaryUrl('A & B')).toBe('/glossary/?q=A%20%26%20B#shared-title');
  });
});

describe('TermsBrowser', () => {
  it('starts from the address, shows who uses each translation and filters mixed ones', async () => {
    window.history.replaceState(null, '', '/glossary/?q=Copper');
    render(<TermsBrowser load={async () => body} />);
    expect(await screen.findByText('2 個用語')).toBeInTheDocument();
    const field = screen.getByLabelText('搜尋用語');
    expect(field).toHaveValue('Copper');
    await userEvent.clear(field);
    expect(await screen.findByText('4 個用語')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('只看譯法不一致的'));
    expect(await screen.findByText('1 個用語')).toBeInTheDocument();
    expect(screen.queryByText('Copper')).toBeNull();
    const variant = screen.getByText('已啟用').closest('details')!;
    await userEvent.click(screen.getByText('已啟用'));
    expect(variant).toHaveAttribute('open');
    expect(within(variant).getByRole('link', { name: 'Alpha' })).toHaveAttribute('href', '/mods/a/');
  });

  it('retries after a failed load', async () => {
    const load = vi.fn<() => Promise<typeof body>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(body);
    render(<TermsBrowser load={load} />);
    await userEvent.click(await screen.findByRole('button', { name: '重試' }));
    expect(await screen.findByText('Copper Ingot')).toBeInTheDocument();
  });

  it('explains an empty result', async () => {
    window.history.replaceState(null, '', '/glossary/?q=zzz');
    render(<TermsBrowser load={async () => body} />);
    expect(await screen.findByText(/找不到符合的用語/)).toBeInTheDocument();
  });
});
