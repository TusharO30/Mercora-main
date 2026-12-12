import { describe, expect, it } from 'vitest';
import { discountPercent, formatMoney, pluralize, slugify } from '../format';
describe('format', () => {
  it('formats money, dropping .00 on whole amounts', () => { expect(formatMoney(200)).toBe('$200'); expect(formatMoney(199.99)).toBe('$199.99'); });
  it('computes discount only for real discounts', () => {
    expect([discountPercent(80, 100), discountPercent(100, 100), discountPercent(100, undefined), discountPercent(120, 100)]).toEqual([20, 0, 0, 0]);
  });
  it('pluralizes and slugifies', () => { expect(pluralize(1, 'item')).toBe('1 item'); expect(pluralize(3, 'item')).toBe('3 items'); expect(slugify(' Home & Living! ')).toBe('home-living'); });
});
