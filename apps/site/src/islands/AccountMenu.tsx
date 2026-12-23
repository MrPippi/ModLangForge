import { useCallback, useEffect, useRef, useState, type FocusEvent, type RefObject } from 'react';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { s as adminStrings } from '../admin/strings';
import { t } from '../i18n/zh-TW';
import { ME_CHANGED_EVENT } from '../me/meApi';
import { apiSend, loadMe, resetMe, type ApiResult, type FetchLike, type Me } from './api';
import MySuggestions from './MySuggestions';

const PROVIDERS = [
  { id: 'discord', label: 'Discord' },
  { id: 'github', label: 'GitHub' },
] as const;

const ERRORS: Readonly<Record<string, string>> = t.account.errors;
const LOGOUT_PATH = '/api/v1/auth/logout';

function startUrl(provider: string, link: boolean): string {
  const url = new URL(window.location.href);
  url.searchParams.delete('auth_error');
  const params = new URLSearchParams({ returnTo: `${url.pathname}${url.search}` });
  if (link) params.set('link', '1');
  return `/api/v1/auth/${provider}/start?${params.toString()}`;
}

function removeAuthErrorParam(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('auth_error');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function AuthError() {
  const [code] = useState(() => new URLSearchParams(window.location.search).get('auth_error'));
  // 顯示一次後從網址移除，重新整理或分享連結時不會再出現
  useEffect(() => {
    if (code !== null) removeAuthErrorParam();
  }, [code]);
  if (!code) return null;
  return <p role="alert" className="absolute top-full right-0 z-40 mt-2 w-56 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger shadow-raise">{Object.hasOwn(ERRORS, code) ? ERRORS[code] : ERRORS.default}</p>;
}

/** CSRF cookie 過期（bad_csrf）時重新取得 token 再試一次 */
async function logoutWithRetry(fetchImpl: FetchLike): Promise<ApiResult<unknown>> {
  const first = await apiSend(LOGOUT_PATH, 'POST', {}, fetchImpl);
  if (first.ok || first.code !== 'bad_csrf') return first;
  resetMe();
  return apiSend(LOGOUT_PATH, 'POST', {}, fetchImpl);
}

/** 焦點移到 container 以外時回傳 true；relatedTarget 為 null（點到不能聚焦的地方）交給 pointerdown 處理 */
function focusLeft(e: FocusEvent<HTMLElement>): boolean {
  return e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget);
}

/** 開啟時：Escape 關閉並把焦點還給 summary；點選單外關閉 */
function useMenuDismiss(open: boolean, close: () => void, root: RefObject<HTMLDivElement | null>, summary: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      summary.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, close, root, summary]);
}

function useMe(fetchImpl: FetchLike) {
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    const result = await loadMe(fetchImpl);
    if (result.ok) setMe(result.data);
    setFailed(!result.ok);
  }, [fetchImpl]);
  useEffect(() => {
    let alive = true;
    void loadMe(fetchImpl).then((result) => {
      if (!alive) return;
      if (result.ok) setMe(result.data);
      setFailed(!result.ok);
    });
    const onChanged = () => void reload();
    window.addEventListener(ME_CHANGED_EVENT, onChanged);
    return () => {
      alive = false;
      window.removeEventListener(ME_CHANGED_EVENT, onChanged);
    };
  }, [fetchImpl, reload]);
  return { me, failed, reload };
}

interface PanelProps {
  readonly user: Me['user'];
  readonly logoutError: string | null;
  /** 讀不到登入狀態時提供重試；其餘情況為 null */
  readonly onRetry: (() => void) | null;
  readonly onOpenMine: () => void;
  readonly onLogout: () => void;
}

const ITEM = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-sm text-fg hover:bg-surface-2';

/** 名稱以 CSS 內容顯示：summary 已有同名文字，避免同一段文字在 DOM 內出現兩次 */
function WhoRow({ user }: { readonly user: NonNullable<Me['user']> }) {
  return (
    <div className="mb-1 flex items-center gap-3 border-b border-line px-3 pt-2 pb-3">
      <Avatar uuid={null} name={user.displayName} size={40} />
      <div className="min-w-0">
        <p data-name={user.displayName} className="truncate font-bold before:content-[attr(data-name)]" />
        <p className="text-xs text-muted">{`身分：${adminStrings.roles[user.role]}`}</p>
      </div>
    </div>
  );
}

function MenuPanel({ user, logoutError, onRetry, onOpenMine, onLogout }: PanelProps) {
  const linked = new Set(user?.identities.map((i) => i.provider) ?? []);
  return (
    <div className="absolute top-full right-0 z-40 mt-2 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-0.5 rounded-xl bg-surface p-2 shadow-raise ring-1 ring-line">
      {user && <WhoRow user={user} />}
      {onRetry && (
        <div className="mb-1 border-b border-line px-3 pt-1 pb-1">
          <p className="text-xs text-danger">{t.account.meFailed}</p>
          <button type="button" className="link min-h-11 cursor-pointer text-sm" onClick={onRetry}>{t.download.retry}</button>
        </div>
      )}
      {!user && PROVIDERS.map((p) => (
        <a key={p.id} className={ITEM} href={startUrl(p.id, false)}><Icon name={p.id === 'github' ? 'github' : 'user'} className="text-muted" />{t.account.loginWith(p.label)}</a>
      ))}
      {user && <a className={ITEM} href="/me/"><Icon name="user" className="text-muted" />{t.account.profile}</a>}
      <button type="button" className={ITEM} onClick={onOpenMine}><Icon name="list" className="text-muted" />{t.account.mySuggestions}</button>
      {user && user.role !== 'contributor' && <a className={ITEM} href="/admin/"><Icon name="shield" className="text-muted" />{t.account.admin}</a>}
      {user && PROVIDERS.filter((p) => !linked.has(p.id)).map((p) => (
        <a key={p.id} className={ITEM} href={startUrl(p.id, true)}><Icon name="link" className="text-muted" />{t.account.linkWith(p.label)}</a>
      ))}
      {user && <button type="button" className={`${ITEM} border-t border-line`} onClick={onLogout}><Icon name="logout" className="text-muted" />{t.account.logout}</button>}
      {!user && <p className="mt-1 border-t border-line px-3 pt-2 pb-1 text-xs text-muted">{t.account.anonymousNote}</p>}
      {logoutError && <p role="alert" className="px-3 py-1 text-xs text-danger">{logoutError}</p>}
    </div>
  );
}

export default function AccountMenu({ fetchImpl = fetch }: { readonly fetchImpl?: FetchLike }) {
  const { me, failed, reload } = useMe(fetchImpl);
  const [open, setOpen] = useState(false);
  const [showMine, setShowMine] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const summary = useRef<HTMLElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const closeMine = useCallback(() => setShowMine(false), []);
  useMenuDismiss(open, close, root, summary);

  const logout = async () => {
    setLogoutError(null);
    const result = await logoutWithRetry(fetchImpl);
    if (!result.ok) return setLogoutError(result.message);
    setOpen(false);
    resetMe();
    await reload();
    // 讓同頁其他島（例如 /me/）也回到登出狀態
    window.dispatchEvent(new Event(ME_CHANGED_EVENT));
  };
  const openMine = () => {
    // 選單收起後按鈕會被隱藏：先把焦點移到 summary，對話框關閉時才有地方可以回去
    summary.current?.focus();
    setOpen(false);
    setShowMine(true);
  };

  // 載入中先保留登入按鈕的寬度，避免頁首跳動
  if (!me && !failed) return <span aria-hidden="true" data-testid="account-placeholder" className="inline-block min-h-11 min-w-11 md:min-w-20" />;
  const user = me?.user ?? null;
  return (
    <div ref={root} className="relative text-sm">
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} onBlur={(e) => focusLeft(e) && close()}>
        <summary ref={summary} className={`flex min-h-11 cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden ${user ? 'min-w-11 justify-center gap-2 rounded-lg px-1 hover:bg-surface-2 lg:px-2' : 'btn btn-secondary px-3'}`}>
          {user ? (
            <>
              <Avatar uuid={null} name={user.displayName} size={32} />
              {/* 大螢幕顯示名稱，小螢幕只留頭像 */}
              <span className="sr-only lg:not-sr-only lg:max-w-32 lg:truncate lg:font-medium lg:text-fg">{user.displayName}</span>
            </>
          ) : (
            <>
              <Icon name="user" />
              <span className="sr-only md:not-sr-only md:whitespace-nowrap">{t.account.login}</span>
            </>
          )}
        </summary>
        <MenuPanel user={user} logoutError={logoutError} onRetry={me ? null : () => void reload()} onOpenMine={openMine} onLogout={() => void logout()} />
      </details>
      <AuthError />
      {showMine && <MySuggestions fetchImpl={fetchImpl} loggedIn={user !== null} onClose={closeMine} />}
    </div>
  );
}
