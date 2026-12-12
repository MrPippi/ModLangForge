import type { SummaryStatus } from '../lib/summary';
import { STATUS_LABELS } from '../lib/format';

const STYLES: Readonly<Record<SummaryStatus, string>> = {
  machine: 'badge-warn',
  partial: 'badge-info',
  builtin: 'badge-info',
  reviewed: 'badge-ok',
};

export function StatusBadge({ status, className = '' }: { readonly status: SummaryStatus; readonly className?: string }) {
  return <span className={`badge shrink-0 ${STYLES[status]} ${className}`.trim()}>{STATUS_LABELS[status]}</span>;
}
