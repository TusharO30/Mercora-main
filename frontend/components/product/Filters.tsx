'use client';
import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { formatMoney } from '@/lib/format';
import { SORT_OPTIONS, activeFilterCount, hrefFor, withFilter, type ListQuery, type SortValue } from '@/lib/query';
import type { Facets } from '@/lib/types';

const BASE = '/products';
function useNavigate() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return { pending, go: (q: ListQuery) => start(() => router.push(hrefFor(BASE, q), { scroll: false })) };
}
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const clearFilters = (): Partial<ListQuery> => ({ categories: [], brands: [], minPrice: undefined, maxPrice: undefined });

function buckets(min: number, max: number) {
  if (!(max > min)) return [];
  const step = Math.max(10, Math.ceil((max - min) / 4 / 10) * 10);
  const out: Array<{ min: number; max?: number; label: string }> = [];
  for (let lo = Math.floor(min / 10) * 10; lo < max; lo += step) {
    const hi = lo + step;
    out.push(hi >= max ? { min: lo, label: `${formatMoney(lo)} and above` } : { min: lo, max: hi, label: `${formatMoney(lo)} – ${formatMoney(hi)}` });
    if (hi >= max) break;
  }
  return out;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details open className="group border-b border-line py-5 first:pt-0 last:border-0">
      <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-extrabold uppercase tracking-wider text-ink [&::-webkit-details-marker]:hidden">
        {title}<ChevronDown className="h-4 w-4 text-ink-3 transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}
function CheckRow({ label, count, checked, onChange }: { label: string; count?: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1.5 text-sm text-ink-2 hover:text-ink">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded border border-ink-4 bg-white text-white transition peer-checked:border-brand peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-1">
        <Check className={`h-3 w-3 ${checked ? 'opacity-100' : 'opacity-0'}`} strokeWidth={3} aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="tnum text-xs text-ink-3">({count})</span>}
    </label>
  );
}

function FilterPanel({ facets, query, onChange }: { facets: Facets | null; query: ListQuery; onChange: (patch: Partial<ListQuery>) => void }) {
  const [brandFilter, setBrandFilter] = useState('');
  const [min, setMin] = useState(query.minPrice?.toString() ?? '');
  const [max, setMax] = useState(query.maxPrice?.toString() ?? '');
  useEffect(() => { setMin(query.minPrice?.toString() ?? ''); setMax(query.maxPrice?.toString() ?? ''); }, [query.minPrice, query.maxPrice]);
  const bs = useMemo(() => (facets ? buckets(facets.priceRange.min, facets.priceRange.max) : []), [facets]);
  if (!facets) return <p className="text-sm text-ink-3">Filters are unavailable right now.</p>;
  const brands = facets.brands.filter((b) => b.name.toLowerCase().includes(brandFilter.trim().toLowerCase()));
  const num = (s: string) => (s === '' || !Number.isFinite(Number(s)) ? undefined : Number(s));
  return (
    <div>
      {facets.categories.length > 0 && (
        <Section title="Categories">
          {facets.categories.map((c) => <CheckRow key={c.name} label={c.name} count={c.count} checked={query.categories.includes(c.name)} onChange={() => onChange({ categories: toggle(query.categories, c.name) })} />)}
        </Section>
      )}
      {facets.brands.length > 0 && (
        <Section title="Brand">
          {facets.brands.length > 8 && <input value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} placeholder="Search brand" aria-label="Search brands" className="field mb-2 !py-2 text-sm" />}
          <div className="max-h-56 overflow-y-auto pr-1">
            {brands.map((b) => <CheckRow key={b.name} label={b.name} count={b.count} checked={query.brands.includes(b.name)} onChange={() => onChange({ brands: toggle(query.brands, b.name) })} />)}
            {brands.length === 0 && <p className="text-sm text-ink-3">No brands match.</p>}
          </div>
        </Section>
      )}
      <Section title="Price">
        {bs.map((b) => {
          const on = query.minPrice === b.min && query.maxPrice === b.max;
          return <CheckRow key={b.label} label={b.label} checked={on} onChange={() => onChange(on ? { minPrice: undefined, maxPrice: undefined } : { minPrice: b.min, maxPrice: b.max })} />;
        })}
        <div className="mt-3 flex items-center gap-2">
          <input inputMode="decimal" aria-label="Minimum price" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value)} className="field tnum !px-3 !py-2 text-sm" />
          <span className="text-ink-3">–</span>
          <input inputMode="decimal" aria-label="Maximum price" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value)} className="field tnum !px-3 !py-2 text-sm" />
          <button type="button" onClick={() => onChange({ minPrice: num(min), maxPrice: num(max) })} className="btn-outline !px-3 !py-2 text-xs">Go</button>
        </div>
      </Section>
    </div>
  );
}

export function FilterSidebar({ facets, query }: { facets: Facets | null; query: ListQuery }) {
  const { go, pending } = useNavigate();
  return (
    <aside aria-label="Filters" className={`hidden w-64 shrink-0 lg:block ${pending ? 'opacity-60' : ''}`}>
      <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto pr-3">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <h2 className="text-base">Filters</h2>
          {activeFilterCount(query) > 0 && <button onClick={() => go(withFilter(query, clearFilters()))} className="text-xs font-bold uppercase tracking-wide text-brand-dark hover:underline">Clear all</button>}
        </div>
        <div className="pt-5"><FilterPanel facets={facets} query={query} onChange={(p) => go(withFilter(query, p))} /></div>
      </div>
    </aside>
  );
}

export function MobileFilters({ facets, query }: { facets: Facets | null; query: ListQuery }) {
  const { go } = useNavigate();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(query);
  const count = activeFilterCount(query);
  useEffect(() => setDraft(query), [query]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-outline !px-4 !py-2.5 text-xs lg:hidden">
        <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filter
        {count > 0 && <span className="tnum grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] text-white">{count}</span>}
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] animate-sheet-up flex-col rounded-t-2xl bg-white shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-5 py-4"><h2 className="text-base">Filters</h2><button onClick={() => setOpen(false)} aria-label="Close filters" className="rounded p-1"><X className="h-5 w-5" /></button></div>
            <div className="flex-1 overflow-y-auto px-5 py-5"><FilterPanel facets={facets} query={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} /></div>
            <div className="pb-safe grid grid-cols-2 gap-3 border-t border-line p-4">
              <button className="btn-outline" onClick={() => setDraft((d) => ({ ...d, ...clearFilters() }))}>Clear</button>
              <button className="btn-primary" onClick={() => { setOpen(false); go(withFilter(query, { categories: draft.categories, brands: draft.brands, minPrice: draft.minPrice, maxPrice: draft.maxPrice })); }}>Apply</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function SortSelect({ query }: { query: ListQuery }) {
  const { go, pending } = useNavigate();
  return (
    <label className={`flex items-center gap-2 text-sm ${pending ? 'opacity-60' : ''}`}>
      <span className="hidden text-ink-3 sm:inline">Sort by:</span>
      <span className="relative">
        <select aria-label="Sort products" value={query.sort} onChange={(e) => go(withFilter(query, { sort: e.target.value as SortValue }))}
          className="h-10 cursor-pointer appearance-none rounded-md border border-line bg-white pl-3 pr-9 text-sm font-semibold text-ink focus:border-ink focus:outline-none">
          {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
      </span>
    </label>
  );
}

export function ActiveFilters({ query }: { query: ListQuery }) {
  const { go } = useNavigate();
  const chips: Array<{ key: string; label: string; remove: () => void }> = [
    ...query.categories.map((c) => ({ key: `c-${c}`, label: c, remove: () => go(withFilter(query, { categories: query.categories.filter((x) => x !== c) })) })),
    ...query.brands.map((b) => ({ key: `b-${b}`, label: b, remove: () => go(withFilter(query, { brands: query.brands.filter((x) => x !== b) })) })),
  ];
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    chips.push({ key: 'price', label: `${query.minPrice !== undefined ? formatMoney(query.minPrice) : 'Any'} – ${query.maxPrice !== undefined ? formatMoney(query.maxPrice) : 'Any'}`, remove: () => go(withFilter(query, { minPrice: undefined, maxPrice: undefined })) });
  }
  if (chips.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Applied filters">
      {chips.map((c) => <li key={c.key}><button onClick={c.remove} className="chip group hover:border-ink" aria-label={`Remove filter ${c.label}`}>{c.label}<X className="h-3 w-3 text-ink-3 group-hover:text-brand" aria-hidden /></button></li>)}
      <li><button onClick={() => go(withFilter(query, clearFilters()))} className="px-1 text-xs font-bold uppercase tracking-wide text-brand-dark hover:underline">Clear all</button></li>
    </ul>
  );
}
