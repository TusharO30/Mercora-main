const TONES: Record<string, string> = {
  PENDING: 'bg-flash-soft text-flash', PENDING_APPROVAL: 'bg-flash-soft text-flash',
  CONFIRMED: 'bg-success-soft text-success', APPROVED: 'bg-success-soft text-success', FULFILLED: 'bg-success-soft text-success',
  CANCELLED: 'bg-surface text-ink-3', EXPIRED: 'bg-surface text-ink-3', REJECTED: 'bg-danger-soft text-danger',
};
export default function StatusPill({ status }: { status: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide ${TONES[status] ?? 'bg-surface text-ink-2'}`}>{status.replace('_', ' ')}</span>;
}
