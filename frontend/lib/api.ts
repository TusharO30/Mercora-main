/**
 * Server-side data layer (React Server Components only). Talks to the gateway on the INTERNAL url, with a hard
 * timeout and the Next data cache, so a traffic spike on the catalogue is absorbed here instead of hammering the
 * product-service. Failures are RETURNED (`error: true`), not thrown, so pages can show an honest
 * "we couldn't load this" state that is distinct from "no results".
 */
import { serverApiUrl } from './site';
import { toBackendParams, type ListQuery } from './query';
import type { Facets, Page, Product, StockMap } from './types';

const TIMEOUT_MS = 4000;
export interface Result<T> { data: T | null; error: boolean }

async function get<T>(path: string, next: { revalidate: number; tags?: string[] }): Promise<Result<T>> {
  try {
    const res = await fetch(`${serverApiUrl()}${path}`, { next, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: 'application/json' } });
    if (res.status === 404) return { data: null, error: false };
    if (!res.ok) return { data: null, error: true };
    return { data: (await res.json()) as T, error: false };
  } catch { return { data: null, error: true }; }
}

export async function getProductsPage(q: ListQuery): Promise<Result<Page<Product>>> {
  const r = await get<Page<Product>>(`/api/v1/products?${toBackendParams(q)}`, { revalidate: 30, tags: ['products'] });
  return r.error ? r : { data: r.data ?? { content: [], page: q.page - 1, size: q.size, totalElements: 0, totalPages: 0 }, error: false };
}
export const getProduct = (id: string) => get<Product>(`/api/v1/products/${encodeURIComponent(id)}`, { revalidate: 30, tags: ['products'] });
export const getFacets = () => get<Facets>('/api/v1/products/facets', { revalidate: 300, tags: ['facets'] });

/** Live stock for a set of products in ONE round trip. A missing key means unknown. */
export async function getStocks(ids: string[]): Promise<StockMap> {
  const unique = [...new Set(ids)].slice(0, 100);
  if (unique.length === 0) return {};
  return (await get<StockMap>(`/api/v1/inventory/stock?ids=${unique.join(',')}`, { revalidate: 5 })).data ?? {};
}
