export type Notice = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

export default function NoticeLine({ notice }: { readonly notice: Notice }) {
  if (!notice) return null;
  const error = notice.kind === 'error';
  return <p role={error ? 'alert' : 'status'} className={error ? 'rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger' : 'rounded-lg bg-primary-soft px-3 py-2 text-sm text-fg'}>{notice.text}</p>;
}
