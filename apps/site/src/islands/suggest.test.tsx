import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SuggestDialog from './SuggestDialog';
import { resetMe } from './api';
import { submitSuggestion } from './suggestApi';

beforeEach(() => resetMe());

const turnstile = vi.hoisted(() => ({ mounts: 0 }));
vi.mock('./TurnstileWidget', async () => {
  const { useRef } = await import('react');
  function FakeTurnstile({ onToken, onError }: { onToken: (t: string) => void; onError: () => void }) {
    const n = useRef(0);
    if (n.current === 0) n.current = ++turnstile.mounts;
    return (
      <>
        <button type="button" onClick={() => onToken(`tok${n.current}`)}>通過驗證</button>
        <button type="button" onClick={onError}>模擬載入失敗</button>
      </>
    );
  }
  return { default: FakeTurnstile };
});

const modJson = { version: 1, meta: {}, en_us: { a: 'Apple %s', b: 'Banana' }, zh_tw: { a: '蘋果 %s' } };
const jsonRes = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });

describe('submitSuggestion', () => {
  it('maps success and error envelopes', async () => {
    const meRes = jsonRes({ ok: true, data: { user: null, csrfToken: 'csrf' } });
    const okFetch = vi.fn(async (url: string) => (url === '/api/v1/me' ? meRes : jsonRes({ ok: true, data: { id: 3, formatWarning: true } }, 201)));
    expect(await submitSuggestion({ modId: 'm', key: 'a', proposed: 'x', turnstileToken: 't' }, okFetch as never))
      .toEqual({ ok: true, id: 3, formatWarning: true });
    resetMe();
    const errFetch = vi.fn(async (url: string) => (url === '/api/v1/me' ? meRes : jsonRes({ ok: false, error: { code: 'rate_limited', message: '太頻繁' } }, 429)));
    expect(await submitSuggestion({ modId: 'm', key: 'a', proposed: 'x', turnstileToken: 't' }, errFetch as never))
      .toEqual({ ok: false, code: 'rate_limited', message: '太頻繁' });
    resetMe();
    const netFetch = vi.fn(async () => { throw new Error('offline'); });
    expect(await submitSuggestion({ modId: 'm', key: 'a', proposed: 'x', turnstileToken: 't' }, netFetch as never))
      .toMatchObject({ ok: false, code: 'network' });
  });
});

describe('SuggestDialog', () => {
  function mount(fetchImpl = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === '/api/v1/me') return jsonRes({ ok: true, data: { user: null, csrfToken: 'csrf' } });
    return url.endsWith('.json') ? jsonRes(modJson) : jsonRes({ ok: true, data: { id: 1, formatWarning: false } }, 201);
  })) {
    document.body.innerHTML = '<button data-suggest-key="a">建議修改</button>';
    render(<SuggestDialog modId="m" fetchImpl={fetchImpl as never} />);
    return fetchImpl;
  }

  it('opens from a row button, submits after Turnstile, and confirms', async () => {
    const fetchImpl = mount();
    await userEvent.click(screen.getByText('建議修改', { selector: 'button[data-suggest-key]' }));
    expect(await screen.findByText('Apple %s')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('建議譯文'));
    await userEvent.type(screen.getByLabelText('建議譯文'), '紅蘋果 %s');
    await userEvent.click(screen.getByText('通過驗證'));
    await userEvent.click(screen.getByRole('button', { name: '送出建議' }));
    expect(await screen.findByText(/感謝/)).toBeInTheDocument();
    const post = fetchImpl.mock.calls.find(([u]) => String(u).endsWith('/api/v1/suggestions'));
    expect(JSON.parse(String((post?.[1] as RequestInit).body))).toMatchObject({ modId: 'm', key: 'a', proposed: '紅蘋果 %s', turnstileToken: expect.stringMatching(/^tok\d+$/) });
    expect((post?.[1] as RequestInit).headers).toMatchObject({ 'X-CSRF-Token': 'csrf' });
  });

  it('warns about format codes before submitting', async () => {
    mount();
    await userEvent.click(screen.getByText('建議修改', { selector: 'button[data-suggest-key]' }));
    await userEvent.clear(await screen.findByLabelText('建議譯文'));
    await userEvent.type(screen.getByLabelText('建議譯文'), '紅蘋果');
    expect(screen.getByText(/特殊符號/)).toBeInTheDocument();
  });

  it('searches all entries of the mod', async () => {
    mount();
    await userEvent.click(screen.getByRole('button', { name: '搜尋這個模組的所有文字' }));
    await userEvent.type(await screen.findByLabelText('搜尋文字'), 'banana');
    await waitFor(() => expect(screen.getByText('Banana')).toBeInTheDocument());
    expect(screen.queryByText('Apple %s')).not.toBeInTheDocument();
  });

  it('requires a fresh Turnstile token after a failed submit', async () => {
    let posts = 0;
    const fetchImpl = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url === '/api/v1/me') return jsonRes({ ok: true, data: { user: null, csrfToken: 'csrf' } });
      if (url.endsWith('.json')) return jsonRes(modJson);
      posts += 1;
      return posts === 1
        ? jsonRes({ ok: false, error: { code: 'rate_limited', message: '太頻繁' } }, 429)
        : jsonRes({ ok: true, data: { id: 1, formatWarning: false } }, 201);
    });
    mount(fetchImpl);
    await userEvent.click(screen.getByText('建議修改', { selector: 'button[data-suggest-key]' }));
    await userEvent.clear(await screen.findByLabelText('建議譯文'));
    await userEvent.type(screen.getByLabelText('建議譯文'), '紅蘋果 %s');
    await userEvent.click(screen.getByText('通過驗證'));
    await userEvent.click(screen.getByRole('button', { name: '送出建議' }));
    expect(await screen.findByText('太頻繁')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '送出建議' }));
    expect(await screen.findByText('請先完成人機驗證。')).toBeInTheDocument();
    expect(posts).toBe(1);
    await userEvent.click(screen.getByText('通過驗證'));
    await userEvent.click(screen.getByRole('button', { name: '送出建議' }));
    expect(await screen.findByText(/感謝/)).toBeInTheDocument();
    const bodies = fetchImpl.mock.calls.filter(([u]) => u.endsWith('/api/v1/suggestions')).map(([, i]) => JSON.parse(String(i?.body)).turnstileToken);
    expect(bodies[0]).not.toBe(bodies[1]);
  });

  it('moves focus in, closes on Escape and restores focus', async () => {
    mount();
    const opener = screen.getByText('建議修改', { selector: 'button[data-suggest-key]' });
    await userEvent.click(opener);
    expect(await screen.findByLabelText('建議譯文')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('focuses the field and restores the opener again on the second open, and announces problems', async () => {
    mount();
    const opener = screen.getByText('建議修改', { selector: 'button[data-suggest-key]' });
    await userEvent.click(opener);
    await screen.findByLabelText('建議譯文');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(opener);
    const field = await screen.findByLabelText('建議譯文');
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('aria-invalid', 'false');
    await userEvent.clear(field);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(/譯文不能是空白。/);
    expect(screen.getByRole('status')).toHaveTextContent('譯文不能是空白。');
    await userEvent.keyboard('{Escape}');
    expect(opener).toHaveFocus();
  });

  it('focuses the search input and shows loading text', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    mount(vi.fn(async () => { await gate; return jsonRes(modJson); }));
    await userEvent.click(screen.getByRole('button', { name: '搜尋這個模組的所有文字' }));
    expect(screen.getByText('載入中…')).toBeInTheDocument();
    release();
    expect(await screen.findByLabelText('搜尋文字')).toHaveFocus();
  });

  it.each([
    ['the retry button', async () => { await userEvent.click(screen.getByRole('button', { name: '重試' })); }],
    ['reopening the dialog', async () => {
      await userEvent.click(screen.getByRole('button', { name: '關閉' }));
      await userEvent.click(screen.getByRole('button', { name: '搜尋這個模組的所有文字' }));
    }],
  ])('loads again after a failure via %s', async (_label, again) => {
    let calls = 0;
    mount(vi.fn(async () => (++calls === 1 ? jsonRes({}, 500) : jsonRes(modJson))));
    await userEvent.click(screen.getByRole('button', { name: '搜尋這個模組的所有文字' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('載入譯文失敗');
    await again();
    expect(await screen.findByLabelText('搜尋文字')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('explains a failed verification script and lets the visitor retry', async () => {
    mount();
    await userEvent.click(screen.getByText('建議修改', { selector: 'button[data-suggest-key]' }));
    await userEvent.clear(await screen.findByLabelText('建議譯文'));
    await userEvent.type(screen.getByLabelText('建議譯文'), '紅蘋果 %s');
    const before = turnstile.mounts;
    await userEvent.click(screen.getByText('模擬載入失敗'));
    expect(screen.getByRole('alert')).toHaveTextContent('人機驗證載入失敗');
    expect(screen.getByRole('button', { name: '送出建議' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: '重試' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(turnstile.mounts).toBe(before + 1);
    expect(screen.getByRole('button', { name: '送出建議' })).toBeEnabled();
  });

  it('shows a no-match message when the clicked key is not in the loaded entries', async () => {
    document.body.innerHTML = '<button data-suggest-key="ghost">建議修改</button>';
    render(<SuggestDialog modId="m" fetchImpl={vi.fn(async () => jsonRes(modJson)) as never} />);
    await userEvent.click(screen.getByText('建議修改', { selector: 'button[data-suggest-key]' }));
    expect(await screen.findByText('找不到符合的文字。')).toBeInTheDocument();
  });
});
