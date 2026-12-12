import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

/** 1 … 4 5 [6] 7 8 … 20 */
function windowOf(page: number, total: number): Array<number | '…'> {
  const sorted = [...new Set([1, total, page - 1, page, page + 1])].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: Array<number | '…'> = [];
  sorted.forEach((p, i) => { if (i > 0 && p - sorted[i - 1] > 1) out.push('…'); out.push(p); });
  return out;
}
export default function Pagination({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor: (p: number) => string }) {
  if (totalPages <= 1) return null;
  const base = 'grid h-10 min-w-10 place-items-center rounded-full px-3 text-sm font-semibold transition';
  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
      {page > 1 && <Link href={hrefFor(page - 1)} rel="prev" className={`${base} border border-line text-ink hover:border-ink`} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Link>}
      {windowOf(page, totalPages).map((p, i) => p === '…'
        ? <span key={`g${i}`} className="px-1 text-ink-3" aria-hidden>…</span>
        : <Link key={p} href={hrefFor(p)} aria-current={p === page ? 'page' : undefined} aria-label={`Page ${p}`} className={`${base} tnum ${p === page ? 'bg-ink text-white' : 'text-ink hover:bg-surface'}`}>{p}</Link>)}
      {page < totalPages && <Link href={hrefFor(page + 1)} rel="next" className={`${base} border border-line text-ink hover:border-ink`} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Link>}
    </nav>
  );
}
