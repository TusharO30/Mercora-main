import { describe, expect, it } from 'vitest';
import { clampQty, mergeLine, totalDiscount, totalItems, totalMrp, totalPrice } from '../cart-math';
import type { CartLine } from '../types';

const line = (o: Partial<CartLine> = {}): CartLine => ({ productId: 'p1', sku: 'S1', name: 'Thing', price: 80, mrp: 100, quantity: 1, ...o });
describe('cart math', () => {
  it('computes totals, MRP and discount', () => {
    const lines = [line({ quantity: 2 }), line({ productId: 'p2', price: 50, mrp: null, quantity: 1 })];
    expect([totalItems(lines), totalPrice(lines), totalMrp(lines), totalDiscount(lines)]).toEqual([3, 210, 250, 40]);
  });
  it('does not accumulate floating point error', () => expect(totalPrice([line({ price: 0.1, mrp: null, quantity: 3 })])).toBe(0.3));
  it('ignores an MRP not above the selling price', () => expect(totalDiscount([line({ price: 100, mrp: 90 })])).toBe(0));
  it('clamps quantities to [1, max]', () => {
    expect([clampQty(0), clampQty(999), clampQty(NaN), clampQty(3.7)]).toEqual([1, 10, 1, 3]);
  });
  it('merges repeated adds into one line and caps the total', () => {
    const m = mergeLine([line({ quantity: 8 })], line({ quantity: 5 }));
    expect(m).toHaveLength(1);
    expect(m[0].quantity).toBe(10);
  });
  it('does not mutate its input', () => { const o = [line()]; mergeLine(o, line({ quantity: 2 })); expect(o[0].quantity).toBe(1); });
});
