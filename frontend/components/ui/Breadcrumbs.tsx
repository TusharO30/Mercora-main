import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

export default function Breadcrumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-ink-3">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={`${it.label}-${i}`} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-ink-4" aria-hidden />}
            {it.href ? <Link href={it.href} className="hover:text-brand">{it.label}</Link> : <span aria-current="page" className="font-semibold text-ink">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
