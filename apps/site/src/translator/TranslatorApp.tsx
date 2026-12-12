import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { t } from './i18n/zh-TW';
import { flushPendingSaves, useWorkspace } from './store/workspaceStore';
import { ConfirmButton } from './ui/ConfirmButton';
import { ConflictDialog } from './ui/ConflictDialog';
import { DropZone } from './ui/DropZone';
import { Editor } from './ui/Editor';
import { ExportDialog } from './ui/ExportDialog';
import { ModList } from './ui/ModList';
import { ModpackLoader } from './ui/ModpackLoader';
import { ToastContainer } from './ui/Toast';

function usePersistenceLifecycle() {
  const init = useWorkspace((s) => s.init);
  useEffect(() => {
    void init();
    const flush = () => void flushPendingSaves();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [init]);
}

function Toolbar({ onExport }: { readonly onExport: () => void }) {
  const hasMods = useWorkspace((s) => s.mods.length > 0);
  const clearWorkspace = useWorkspace((s) => s.clearWorkspace);
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
      <div className="page-head min-w-0 flex-1">
        <h1 className="text-[28px] font-black sm:text-[34px]">{t.app.title}</h1>
        <p className="text-muted">{t.app.subtitle}</p>
      </div>
      {hasMods && (
        <div className="flex flex-wrap gap-2">
          <ConfirmButton label={t.app.clearWorkspace} confirmLabel={t.app.clearConfirm} onConfirm={() => void clearWorkspace()} className="btn btn-secondary" />
          <button type="button" className="btn btn-primary" onClick={onExport}><Icon name="download" />{t.app.export}</button>
        </div>
      )}
    </div>
  );
}

function Workspace() {
  return (
    <div className="card flex flex-col overflow-hidden p-0 md:h-[calc(100vh-14rem)] md:min-h-[28rem] md:flex-row">
      <aside className="flex max-h-72 shrink-0 flex-col gap-3 overflow-y-auto border-b border-line bg-surface-2 p-3 md:max-h-none md:w-64 md:border-r md:border-b-0">
        <DropZone compact />
        <ModpackLoader />
        <ModList />
      </aside>
      <section className="flex h-[70vh] min-w-0 flex-1 flex-col md:h-auto">
        <Editor />
      </section>
    </div>
  );
}

export default function TranslatorApp() {
  usePersistenceLifecycle();
  const hasMods = useWorkspace((s) => s.mods.length > 0);
  const persistent = useWorkspace((s) => s.persistent);
  const [exporting, setExporting] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <Toolbar onExport={() => setExporting(true)} />
      {!persistent && <div role="status" className="rounded-xl bg-warn-soft px-4 py-2.5 text-sm text-fg">{t.app.notPersistent}</div>}
      {hasMods ? (
        <Workspace />
      ) : (
        <div className="flex flex-col gap-5">
          <DropZone />
          <ModpackLoader />
          <aside className="text-sm" aria-labelledby="guide-title">
            <h2 id="guide-title" className="mb-3 text-base font-bold">{t.app.guideTitle}</h2>
            <ol className="grid gap-3.5 md:grid-cols-3">
              {t.app.guideSteps.map((step, i) => (
                <li key={step.title} className="card grid gap-1.5 p-[18px]">
                  <span className="text-xs font-bold text-link" aria-hidden="true">{i + 1}</span>
                  <h3 className="text-base font-bold">{step.title}</h3>
                  <p className="text-sm text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-xl bg-surface-2 p-3 text-xs text-muted">{t.app.privacy}</p>
          </aside>
        </div>
      )}
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      <ConflictDialog />
      <ToastContainer />
    </div>
  );
}
