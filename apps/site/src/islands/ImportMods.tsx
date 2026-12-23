import { type DragEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { t } from '../i18n/zh-TW';
import { requestsUrl, modUrl } from '../lib/config';
import type { ModSummary } from '../lib/summary';
import { useCart } from './cartStore';
import { fetchCatalogIndex } from './catalogIndex';
import { droppedFiles } from './droppedFiles';
import { importFiles, type ImportOutcome, pickImportable } from './importFiles';
import { PackFileError } from './packFileError';
import type { PickedFile } from './scanMods';
import type { SiteProjects } from './siteProjects';

type Phase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'reading'; readonly done: number; readonly total: number }
  | { readonly kind: 'empty' }
  | { readonly kind: 'error'; readonly files: readonly PickedFile[] }
  | { readonly kind: 'badPack' }
  | ({ readonly kind: 'done' } & ImportOutcome);

interface ImportModsProps {
  /** 看得出遊戲版本，且本站有這個版本時呼叫 */
  readonly onVersion: (version: string) => void;
  readonly loadCatalog?: () => Promise<readonly ModSummary[]>;
  readonly loadProjects?: () => Promise<SiteProjects>;
}

const loadIndex = () => fetchCatalogIndex();
/** React 18 的型別沒有 webkitdirectory */
const FOLDER_ATTRIBUTES = { webkitdirectory: '' } as Record<string, string>;
const FOCUS_WITHIN = 'cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring';

function toPicked(list: FileList | null): PickedFile[] {
  return Array.from(list ?? []).map((file) => ({ path: file.webkitRelativePath || file.name, file }));
}

function FilePicker({ className, folder = false, accept, disabled, onPick, children }: {
  readonly className: string;
  readonly folder?: boolean;
  readonly accept?: string;
  readonly disabled: boolean;
  readonly onPick: (files: PickedFile[]) => void;
  readonly children: ReactNode;
}) {
  return (
    <label className={`${className} ${FOCUS_WITHIN} has-disabled:cursor-default has-disabled:opacity-60`}>
      {children}
      <input
        type="file"
        multiple
        disabled={disabled}
        className="sr-only"
        {...(folder ? FOLDER_ATTRIBUTES : { accept })}
        onChange={(e) => {
          const files = toPicked(e.target.files);
          e.target.value = '';
          if (files.length > 0) onPick(files);
        }}
      />
    </label>
  );
}

function ResultGroup({ title, hint, children }: { readonly title: string; readonly hint?: string; readonly children: ReactNode }) {
  return (
    <details className="group border-t border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <Icon name="plus" size={12} className="text-muted transition-transform group-open:rotate-45" />
      </summary>
      <div className="grid gap-2 pb-3 text-sm text-muted">
        {hint && <p>{hint}</p>}
        <ul className="flex max-h-64 flex-wrap gap-x-4 gap-y-1 overflow-y-auto">{children}</ul>
      </div>
    </details>
  );
}

function ModLinks({ mods }: { readonly mods: readonly ModSummary[] }) {
  return mods.map((m) => <li key={m.modId}><a className="link inline-flex min-h-8 items-center" href={modUrl(m.modId)}>{m.name}</a></li>);
}

function versionNote({ value, from, supported }: NonNullable<ImportOutcome['version']>): string {
  if (!supported) return t.importMods.packVersionUnsupported(value);
  return from === 'pack' ? t.importMods.packVersion(value) : t.importMods.version(value);
}

function Result({ result, version }: ImportOutcome) {
  const items = useCart((s) => s.items);
  const addMany = useCart((s) => s.addMany);
  const { translated, builtin, missing, unnamed, noText, unreadable } = result;
  const toAdd = translated.map((m) => m.modId).filter((id) => !items.includes(id));
  return (
    <div className="grid gap-3">
      {translated.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-bold">{t.importMods.found(translated.length)}</p>
          {toAdd.length > 0 ? (
            <button type="button" className="btn btn-primary" onClick={() => addMany(toAdd)}><Icon name="plus" />{t.importMods.addAll(toAdd.length)}</button>
          ) : (
            <p className="flex items-center gap-1.5 text-sm font-medium text-link"><Icon name="check" size={14} />{t.importMods.allAdded}</p>
          )}
        </div>
      ) : (
        <p className="font-bold">{t.importMods.noneFound}</p>
      )}
      {version !== null && <p className="text-sm text-muted">{versionNote(version)}</p>}
      <div>
        {translated.length > 0 && <ResultGroup title={t.importMods.translated(translated.length)}><ModLinks mods={translated} /></ResultGroup>}
        {builtin.length > 0 && <ResultGroup title={t.importMods.builtin(builtin.length)} hint={t.importMods.builtinHint}><ModLinks mods={builtin} /></ResultGroup>}
        {missing.length > 0 && (
          <ResultGroup title={t.importMods.missing(missing.length)} hint={missing.some((m) => m.url !== null) ? `${t.importMods.missingHint}${t.importMods.missingFromList}` : t.importMods.missingHint}>
            {missing.map(({ name, url }) => (
              <li key={name}>
                <a className="link inline-flex min-h-8 items-center gap-1" href={requestsUrl(name, url)} target="_blank" rel="noopener noreferrer">
                  {name}<Icon name="external" size={10} /><span className="sr-only">{t.common.newWindow}</span>
                </a>
              </li>
            ))}
          </ResultGroup>
        )}
        {unreadable.length > 0 && <ResultGroup title={t.importMods.unreadable(unreadable.length)}>{unreadable.map((f) => <li key={f}>{f}</li>)}</ResultGroup>}
      </div>
      {unnamed > 0 && <p className="text-hint">{t.importMods.unnamed(unnamed)}</p>}
      {noText > 0 && <p className="text-hint">{t.importMods.noText(noText)}</p>}
    </div>
  );
}

/** 選擇 mods 資料夾或整合包檔，找出本站有翻譯的模組並一次加入合併資源包；檔案只在瀏覽器裡讀取 */
export function ImportMods({ onVersion, loadCatalog = loadIndex, loadProjects }: ImportModsProps) {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [dragging, setDragging] = useState(false);
  // 每次匯入遞增；較舊的匯入或卸載後的結果一律丟棄
  const run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);

  const start = async (files: readonly PickedFile[]) => {
    const id = ++run.current;
    const update = (next: Phase) => { if (run.current === id) setPhase(next); };
    const { packs, jars } = pickImportable(files);
    if (packs.length + jars.length === 0) return update({ kind: 'empty' });
    update({ kind: 'reading', done: 0, total: packs.length + jars.length });
    try {
      const outcome = await importFiles(files, { loadCatalog, loadProjects, onProgress: (done, total) => update({ kind: 'reading', done, total }) });
      if (run.current !== id) return;
      if (outcome.version?.supported) onVersion(outcome.version.value);
      update({ kind: 'done', ...outcome });
    } catch (err) {
      if (import.meta.env.DEV) console.error('import mods failed', err);
      update(err instanceof PackFileError ? { kind: 'badPack' } : { kind: 'error', files });
      // 讀檔可能還在進行，作廢這次匯入，免得後到的進度蓋掉錯誤訊息
      if (run.current === id) run.current += 1;
    }
  };

  const reading = phase.kind === 'reading';
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (reading) return;
    droppedFiles(e.dataTransfer).then(start, (err: unknown) => {
      if (import.meta.env.DEV) console.error('reading dropped files failed', err);
      setPhase({ kind: 'empty' });
    });
  };

  return (
    <section
      aria-labelledby="import-title"
      data-testid="import-mods"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={onDrop}
      className={`card grid gap-4 p-5 outline-2 outline-offset-2 outline-dashed ${dragging ? 'outline-primary' : 'outline-transparent'}`}
    >
      <div className="grid gap-1.5">
        <h2 id="import-title" className="text-lg font-bold">{t.importMods.title}</h2>
        <p className="text-sm text-muted">{t.importMods.lead}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilePicker folder className="btn btn-secondary" disabled={reading} onPick={(f) => void start(f)}><Icon name="box" />{t.importMods.pickFolder}</FilePicker>
        <FilePicker accept=".mrpack,.zip" className="btn btn-secondary" disabled={reading} onPick={(f) => void start(f)}><Icon name="layers" />{t.importMods.pickPack}</FilePicker>
        <FilePicker accept=".jar" className="link inline-flex min-h-11 items-center text-sm" disabled={reading} onPick={(f) => void start(f)}>{t.importMods.pickFiles}</FilePicker>
      </div>
      <p className="text-hint">{t.importMods.privacy}</p>
      {/* 容器一直存在，內容出現時螢幕報讀器才會讀出；逐一變動的進度不朗讀 */}
      <p role="status" className="sr-only">{reading ? t.importMods.reading : phase.kind === 'done' ? t.importMods.found(phase.result.translated.length) : ''}</p>
      {reading && (
        <div className="grid gap-1.5 text-sm">
          <p aria-hidden="true">{t.importMods.progress(phase.done, phase.total)}</p>
          <progress className="h-2 w-full accent-primary" aria-label={t.importMods.reading} value={phase.done} max={phase.total} />
        </div>
      )}
      {phase.kind === 'empty' && <p role="alert" className="text-sm text-danger">{t.importMods.empty}</p>}
      {phase.kind === 'badPack' && <p role="alert" className="text-sm text-danger">{t.importMods.badPack}</p>}
      {phase.kind === 'error' && (
        <p role="alert" className="flex flex-wrap items-center gap-x-2 text-sm text-danger">
          {t.importMods.failed}
          <button type="button" className="link inline-flex min-h-11 items-center" onClick={() => void start(phase.files)}>{t.download.retry}</button>
        </p>
      )}
      {phase.kind === 'done' && <Result result={phase.result} version={phase.version} />}
    </section>
  );
}
