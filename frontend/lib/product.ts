import { BLUR_BY_SKU, BLUR_FALLBACK } from './blur-data';
import { LOW_STOCK_THRESHOLD } from './site';
import type { Product } from './types';

export const productImage = (p: Pick<Product, 'sku'>): string => `/images/products/${p.sku}.jpg`;
export const blurFor = (sku: string): string => BLUR_BY_SKU[sku] ?? BLUR_FALLBACK;

export type StockState = 'unknown' | 'out' | 'low' | 'in';
export function stockState(stock: number | undefined | null): StockState {
  if (stock === undefined || stock === null) return 'unknown';
  if (stock <= 0) return 'out';
  return stock <= LOW_STOCK_THRESHOLD ? 'low' : 'in';
}
/** Small label above the product name: the brand if we have one, else the category. */
export const eyebrow = (p: Pick<Product, 'brand' | 'category'>): string => p.brand?.trim() || p.category?.trim() || '';
