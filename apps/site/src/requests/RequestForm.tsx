import { useId, useState, type FormEvent } from 'react';
import { REQUEST_LIMITS, REQUEST_PLATFORMS } from '@mlf/core/request';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import type { FetchLike } from '../islands/api';
import { PROVIDERS, startUrl } from '../islands/login';
import { githubModpackRequestUrl, modUrl } from '../lib/config';
import { createRequest, platformSearchUrl, prefilledUrl, wantedName, type CreateResult } from './requestsApi';
import { rs } from './strings';

function FindHint({ name }: { readonly name: string }) {
  return (
    <div className="text-sm text-muted">
      <p>{rs.findFor(name)}</p>
      <p className="flex flex-wrap gap-x-4">
        {REQUEST_PLATFORMS.map((p) => (
          <a key={p} className="link inline-flex min-h-11 items-center gap-1" href={platformSearchUrl(p, name)} target="_blank" rel="noopener noreferrer">
            {rs.findOn[p]}<Icon name="external" size={10} /><span className="sr-only">{t.common.newWindow}</span>
          </a>
        ))}
      </p>
    </div>
  );
}

function LoginPrompt() {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">{rs.loginNote}</p>
      <div className="flex flex-wrap gap-2">
        {PROVIDERS.map((p) => (
          <a key={p.id} className="btn btn-secondary" href={startUrl(p.id, false)}><Icon name={p.id === 'github' ? 'github' : 'user'} />{rs.loginWith(p.label)}</a>
        ))}
      </div>
    </div>
  );
}

function Outcome({ result }: { readonly result: CreateResult }) {
  if (result.kind === 'requested') return <>{rs.requested}</>;
  return <>{rs.alreadyCovered}<a className="link ml-2" href={modUrl(result.modId)}>{rs.viewMod}</a></>;
}

interface Props {
  readonly loggedIn: boolean;
  readonly fetchImpl: FetchLike;
  /** 許願成功後重新載入清單 */
  readonly onRequested: () => void;
}

export function RequestForm({ loggedIn, fetchImpl, onRequested }: Props) {
  const id = useId();
  const [wanted] = useState(() => wantedName(window.location.search));
  const [url, setUrl] = useState(() => prefilledUrl(window.location.search));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateResult | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    const r = await createRequest(url.trim(), fetchImpl);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setResult(r.data);
    setUrl('');
    if (r.data.kind === 'requested') onRequested();
  };

  return (
    <aside className="card grid content-start gap-3 p-5 lg:sticky lg:top-32">
      <h2 className="text-lg font-bold">{rs.formTitle}</h2>
      {loggedIn ? (
        <form className="grid gap-2" onSubmit={(e) => void submit(e)}>
          <label htmlFor={id} className="text-sm font-medium">{rs.urlLabel}</label>
          <input id={id} className="input w-full" type="text" inputMode="url" autoComplete="off" required maxLength={REQUEST_LIMITS.maxUrl}
            placeholder={rs.urlPlaceholder} aria-describedby={`${id}-hint`} value={url} onChange={(e) => setUrl(e.target.value)} />
          <p id={`${id}-hint`} className="text-hint">{rs.urlHint}</p>
          <div><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? rs.submitting : rs.submit}</button></div>
        </form>
      ) : <LoginPrompt />}
      <p role="status" className="text-sm empty:hidden">{result && <Outcome result={result} />}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {wanted !== '' && <FindHint name={wanted} />}
      <p className="border-t border-line pt-3 text-sm text-muted">
        {rs.modpackNote}
        <a className="link ml-1 inline-flex items-center gap-1" href={githubModpackRequestUrl()} target="_blank" rel="noopener noreferrer">
          {rs.modpackCta}<Icon name="external" size={10} /><span className="sr-only">{t.common.newWindow}</span>
        </a>
      </p>
    </aside>
  );
}
