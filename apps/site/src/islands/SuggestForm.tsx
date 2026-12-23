import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { checkFormat } from '@mlf/core/validate';
import { validateSuggestion } from '@mlf/core/review';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { glossaryUrl } from '../lib/config';
import { submitSuggestion } from './suggestApi';
import TurnstileWidget from './TurnstileWidget';

const REJECTION_TEXT = {
  empty: '譯文不能是空白。',
  unchanged: '建議內容與目前譯文相同。',
  too_long: '譯文太長了。',
  note_too_long: '備註太長了。',
} as const;

interface FormProps {
  readonly modId: string;
  readonly entryKey: string;
  readonly source: string;
  readonly current: string | null;
  readonly fetchImpl: typeof fetch;
}

function formatWarningText(source: string, proposed: string): string | null {
  const issue = checkFormat(source, proposed);
  if (!issue) return null;
  return [...issue.missing.map((x) => `缺少 ${x}`), ...issue.extra.map((x) => `多出 ${x}`)].join('、');
}

export default function SuggestForm({ modId, entryKey, source, current, fetchImpl }: FormProps) {
  const [proposed, setProposed] = useState(current ?? '');
  const [note, setNote] = useState('');
  const [token, setToken] = useState('');
  const [phase, setPhase] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState(0);
  const onToken = useCallback((tok: string) => setToken(tok), []);
  const [widgetFailed, setWidgetFailed] = useState(false);
  const onWidgetError = useCallback(() => {
    setWidgetFailed(true);
    setError(null);
  }, []);
  const retryWidget = () => {
    setWidgetFailed(false);
    setChallenge((n) => n + 1);
  };
  const id = useId();
  const warningId = `${id}-warning`;
  const rejectionId = `${id}-rejection`;
  const thanks = useRef<HTMLParagraphElement>(null);
  // 送出後表單整個換成感謝文字：焦點移過去，讓螢幕報讀器讀出
  useEffect(() => {
    if (phase === 'done') thanks.current?.focus();
  }, [phase]);

  const verdict = validateSuggestion({ source, current, proposed, note });
  const warning = formatWarningText(source, proposed);
  const rejection = !verdict.ok && proposed !== (current ?? '') ? REJECTION_TEXT[verdict.reason] : null;
  const describedBy = [warning && warningId, rejection && rejectionId].filter(Boolean).join(' ') || undefined;

  const send = async () => {
    if (!verdict.ok || widgetFailed) return;
    if (token === '') {
      setError(t.suggest.needTurnstile);
      return;
    }
    setPhase('sending');
    setError(null);
    const result = await submitSuggestion({ modId, key: entryKey, proposed, note: note || undefined, turnstileToken: token }, fetchImpl);
    if (result.ok) {
      setPhase('done');
    } else {
      setPhase('idle');
      setError(result.message);
      // Turnstile token 只能使用一次：清除並重新掛載元件以取得新的挑戰
      setToken('');
      setChallenge((n) => n + 1);
    }
  };

  if (phase === 'done') {
    return <p ref={thanks} tabIndex={-1} role="status" className="rounded-xl bg-primary-soft p-4 text-sm font-medium text-fg">{t.suggest.thanks}</p>;
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <p className="text-xs text-subtle"><code className="break-all">{entryKey}</code></p>
      <div className="grid gap-1 text-[13px] text-muted">
        <span>{t.suggest.original}</span>
        <span className="rounded-lg bg-surface-2 px-3 py-2.5 text-[15px] break-words text-fg">{source}</span>
        <a className="link inline-flex min-h-8 items-center gap-1 justify-self-start" href={glossaryUrl(source)} target="_blank" rel="noopener noreferrer">
          {t.suggest.lookUp}<Icon name="external" size={10} /><span className="sr-only">{t.common.newWindow}</span>
        </a>
      </div>
      <div className="grid gap-1 text-[13px] text-muted">
        <span>{t.suggest.current}</span>
        <span className="rounded-lg bg-surface-2 px-3 py-2.5 text-[15px] break-words text-fg">{current ?? t.modPage.untranslated}</span>
      </div>
      <div className="flex flex-col">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          <span>{t.suggest.proposed}</span>
          <textarea
            data-autofocus
            className="input min-h-24 py-2.5"
            aria-label={t.suggest.proposed}
            aria-describedby={describedBy}
            aria-invalid={rejection !== null}
            value={proposed}
            onChange={(e) => setProposed(e.target.value)}
          />
        </label>
        {/* 容器一直存在，內容出現時螢幕報讀器才會讀出 */}
        <div role="status" className="flex flex-col gap-4 [&>*:first-child]:mt-4">
          {warning && <p id={warningId} className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-fg">{t.suggest.formatWarning(warning)}</p>}
          {rejection && <p id={rejectionId} className="text-xs text-danger">{rejection}</p>}
        </div>
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        <span>{t.suggest.note}</span>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <TurnstileWidget key={challenge} onToken={onToken} onError={onWidgetError} />
      {widgetFailed && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-sm text-danger">{t.suggest.turnstileFailed}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={retryWidget}>{t.download.retry}</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="-mx-5 -mb-5 flex justify-end rounded-b-2xl border-t border-line bg-surface-2 px-5 py-3.5">
        <button type="submit" className="btn btn-primary" disabled={!verdict.ok || widgetFailed || phase === 'sending'}>
          {phase === 'sending' ? t.suggest.submitting : t.suggest.submit}
        </button>
      </div>
    </form>
  );
}
