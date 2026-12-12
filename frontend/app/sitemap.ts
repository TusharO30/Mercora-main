import type { MetadataRoute } from 'next';
import { getFacets, getProductsPage } from '@/lib/api';
import { SITE } from '@/lib/site';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ data: page }, { data: facets }] = await Promise.all([getProductsPage({ categories: [], brands: [], sort: 'newest', page: 1, size: 100 }), getFacets()]);
  return [
    { url: SITE.url, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE.url}/products`, changeFrequency: 'daily', priority: 0.9 },
    ...(facets?.categories ?? []).map((c) => ({ url: `${SITE.url}/products?category=${encodeURIComponent(c.name)}`, changeFrequency: 'daily' as const, priority: 0.8 })),
    ...(page?.content ?? []).map((p) => ({ url: `${SITE.url}/products/${p.id}`, lastModified: p.updatedAt, changeFrequency: 'daily' as const, priority: 0.7 })),
  ];
}
