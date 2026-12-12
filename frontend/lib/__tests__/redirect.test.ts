import { describe, expect, it } from 'vitest';
import { safeRedirect } from '../redirect';
describe('safeRedirect', () => {
  it('allows same-site paths', () => { expect(safeRedirect('/cart')).toBe('/cart'); expect(safeRedirect('/products?category=Apparel')).toBe('/products?category=Apparel'); });
  it('rejects absolute and protocol-relative URLs', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) expect(safeRedirect(bad)).toBe('/products');
  });
  it('falls back for empty input', () => { expect(safeRedirect(null)).toBe('/products'); expect(safeRedirect('', '/x')).toBe('/x'); });
});
