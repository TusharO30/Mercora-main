import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_SIZE, activeFilterCount, hrefFor, parseListQuery, toBackendParams, toSearchParams, withFilter } from '../query';

describe('parseListQuery', () => {
  it('applies defaults for an empty query string', () => {
    const q = parseListQuery({});
    expect(q).toMatchObject({ sort: 'recommended', page: 1, size: DEFAULT_PAGE_SIZE, categories: [], brands: [] });
    expect(q.q).toBeUndefined();
  });
  it('rejects unknown sort values and garbage pages', () => {
    expect(parseListQuery({ sort: 'DROP TABLE' }).sort).toBe('recommended');
    expect(parseListQuery({ page: '-3' }).page).toBe(1);
    expect(parseListQuery({ page: 'abc' }).page).toBe(1);
    expect(parseListQuery({ page: '2.9' }).page).toBe(2);
  });
  it('accepts repeated and comma-separated multi-values, de-duplicated', () => {
    const q = parseListQuery({ category: ['Apparel', 'Footwear,Apparel'], brand: 'Neon Styles' });
    expect(q.categories).toEqual(['Apparel', 'Footwear']);
    expect(q.brands).toEqual(['Neon Styles']);
  });
  it('caps the number of filter values and query length', () => {
    expect(parseListQuery({ category: Array.from({ length: 50 }, (_, i) => `c${i}`) }).categories).toHaveLength(12);
    expect(parseListQuery({ q: 'x'.repeat(500) }).q).toHaveLength(80);
  });
  it('sanitises prices and swaps an inverted range', () => {
    expect(parseListQuery({ minPrice: '-5' }).minPrice).toBeUndefined();
    expect(parseListQuery({ minPrice: 'NaN' }).minPrice).toBeUndefined();
    const q = parseListQuery({ minPrice: '200', maxPrice: '50' });
    expect([q.minPrice, q.maxPrice]).toEqual([50, 200]);
  });
});
describe('URL serialisation', () => {
  it('omits defaults so canonical URLs are short', () => expect(hrefFor('/products', parseListQuery({}))).toBe('/products'));
  it('round-trips a full query', () => {
    const o = parseListQuery({ q: 'jacket', category: ['Apparel'], brand: ['Neon Styles'], minPrice: '10', maxPrice: '300', sort: 'price_asc', page: '3' });
    expect(parseListQuery(Object.fromEntries(toSearchParams(o)))).toEqual(o);
  });
  it('maps to 0-based pages for the backend', () => {
    const p = toBackendParams(parseListQuery({ page: '3' }));
    expect(p.get('page')).toBe('2');
    expect(p.get('size')).toBe(String(DEFAULT_PAGE_SIZE));
  });
});
describe('withFilter', () => {
  it('resets to page 1 when the result set changes', () => expect(withFilter(parseListQuery({ page: '4' }), { sort: 'price_desc' }).page).toBe(1));
  it('keeps the page when only the page changes', () => expect(withFilter(parseListQuery({ page: '4' }), { page: 5 }).page).toBe(5));
});
it('counts a price range as one filter', () => expect(activeFilterCount(parseListQuery({ category: 'A,B', minPrice: '1', maxPrice: '9' }))).toBe(3));
