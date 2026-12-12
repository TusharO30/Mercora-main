import { MAX_QTY_PER_LINE } from './site';
import type { CartLine } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;
export const clampQty = (qty: number, max = MAX_QTY_PER_LINE): number =>
  Math.max(1, Math.min(Math.floor(Number.isFinite(qty) ? qty : 1), max));
export const totalItems = (lines: CartLine[]) => lines.reduce((s, l) => s + l.quantity, 0);
/** What the customer pays. */
export const totalPrice = (lines: CartLine[]) => round2(lines.reduce((s, l) => s + l.price * l.quantity, 0));
/** Sum of list prices; falls back to the selling price where no MRP exists. */
export const totalMrp = (lines: CartLine[]) =>
  round2(lines.reduce((s, l) => s + (l.mrp && l.mrp > l.price ? l.mrp : l.price) * l.quantity, 0));
export const totalDiscount = (lines: CartLine[]) => round2(totalMrp(lines) - totalPrice(lines));

/** Merge an added line into the bag, capping quantity. Pure. */
export function mergeLine(lines: CartLine[], incoming: CartLine): CartLine[] {
  if (!lines.some((l) => l.productId === incoming.productId)) return [...lines, { ...incoming, quantity: clampQty(incoming.quantity) }];
  return lines.map((l) => l.productId === incoming.productId ? { ...l, ...incoming, quantity: clampQty(l.quantity + incoming.quantity) } : l);
}
