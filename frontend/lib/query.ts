/**
 * The listing page is entirely URL-driven: filters, sort and page live in the query string, so listings are
 * shareable, back-button friendly, and cacheable per-URL. This is the single source of truth for turning
 * `searchParams` into a validated query, and back into URLs.
 */
export const SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'newest', label: "What's New" },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
] as const;
export type SortValue = (typeof SORT_OPTIONS)[number]['value'];
export const DEFAULT_SORT: SortValue = 'recommended';
export const DEFAULT_PAGE_SIZE = 12;
const MAX_VALUES = 12, MAX_Q = 80;

export interface ListQuery {
  q?: string; categories: string[]; brands: string[]; minPrice?: number; maxPrice?: number;
  sort: SortValue; page: number /* 1-based */; size: number;
}
type Raw = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

function list(v: string | string[] | undefined): string[] {
  const seen = new Set<string>();
  for (const raw of arr(v)) for (const part of raw.split(',')) {
    const t = part.trim().slice(0, 60);
    if (t) seen.add(t);
    if (seen.size >= MAX_VALUES) return [...seen];
  }
  return [...seen];
}
function num(v: string | string[] | undefined): number | undefined {
  const s = arr(v)[0];
  if (s === undefined || s.trim() === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}

export function parseListQuery(sp: Raw, size = DEFAULT_PAGE_SIZE): ListQuery {
  const sortRaw = arr(sp.sort)[0];
  const sort = SORT_OPTIONS.some((o) => o.value === sortRaw) ? (sortRaw as SortValue) : DEFAULT_SORT;
  const p = Number.parseInt(arr(sp.page)[0] ?? '1', 10);
  let minPrice = num(sp.minPrice), maxPrice = num(sp.maxPrice);
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  return {
    q: arr(sp.q)[0]?.trim().slice(0, MAX_Q) || undefined,
    categories: list(sp.category), brands: list(sp.brand), minPrice, maxPrice, sort,
    page: Number.isFinite(p) && p >= 1 ? Math.min(p, 10_000) : 1, size,
  };
}

/** Human-facing URL params; defaults are omitted so canonical URLs stay short. */
export function toSearchParams(q: Partial<ListQuery>): URLSearchParams {
  const p = new URLSearchParams();
  if (q.q) p.set('q', q.q);
  q.categories?.forEach((c) => p.append('category', c));
  q.brands?.forEach((b) => p.append('brand', b));
  if (q.minPrice !== undefined) p.set('minPrice', String(q.minPrice));
  if (q.maxPrice !== undefined) p.set('maxPrice', String(q.maxPrice));
  if (q.sort && q.sort !== DEFAULT_SORT) p.set('sort', q.sort);
  if (q.page && q.page > 1) p.set('page', String(q.page));
  return p;
}
/** Params for the product-service (page is 0-based there). */
export function toBackendParams(q: ListQuery): URLSearchParams {
  const p = new URLSearchParams();
  if (q.q) p.set('q', q.q);
  q.categories.forEach((c) => p.append('category', c));
  q.brands.forEach((b) => p.append('brand', b));
  if (q.minPrice !== undefined) p.set('minPrice', String(q.minPrice));
  if (q.maxPrice !== undefined) p.set('maxPrice', String(q.maxPrice));
  p.set('sort', q.sort); p.set('page', String(q.page - 1)); p.set('size', String(q.size));
  return p;
}
/** Any change to the result set resets pagination to page 1. */
export function withFilter(q: ListQuery, patch: Partial<ListQuery>): ListQuery {
  const resets = Object.keys(patch).some((k) => k !== 'page');
  return { ...q, ...patch, page: patch.page ?? (resets ? 1 : q.page) };
}
export const activeFilterCount = (q: ListQuery): number =>
  q.categories.length + q.brands.length + (q.minPrice !== undefined || q.maxPrice !== undefined ? 1 : 0);
export function hrefFor(base: string, q: Partial<ListQuery>): string {
  const qs = toSearchParams(q).toString();
  return qs ? `${base}?${qs}` : base;
}
