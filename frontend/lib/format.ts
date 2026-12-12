import { SITE } from './site';

const cache = new Map<string, Intl.NumberFormat>();
function fmt(digits: number): Intl.NumberFormat {
  const key = `${SITE.locale}|${SITE.currency}|${digits}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(SITE.locale, { style: 'currency', currency: SITE.currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
    cache.set(key, f);
  }
  return f;
}
/** 199.99 -> "$199.99"; whole amounts drop the decimals: 200 -> "$200". */
export const formatMoney = (amount: number): string => fmt(Number.isInteger(amount) ? 0 : 2).format(amount);
export const formatCurrency = formatMoney;

/** Percentage off, rounded. 0 when there is no real discount. */
export function discountPercent(price: number, mrp?: number | null): number {
  if (!mrp || !Number.isFinite(mrp) || mrp <= price || price < 0) return 0;
  return Math.round((1 - price / mrp) * 100);
}
export function formatDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(SITE.locale, { day: 'numeric', month: 'short', year: 'numeric' });
}
export const pluralize = (n: number, s: string, p = `${s}s`) => `${n} ${n === 1 ? s : p}`;
export const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
