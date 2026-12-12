import { PackageSearch, ServerCrash } from 'lucide-react';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getFacets, getProductsPage, getStocks } from '@/lib/api';
import { pluralize } from '@/lib/format';
import { hrefFor, parseListQuery, type ListQuery } from '@/lib/query';
import { ActiveFilters, FilterSidebar, MobileFilters, SortSelect } from '@/components/product/Filters';
import GridSkeleton from '@/components/product/GridSkeleton';
import ProductCard from '@/components/product/ProductCard';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';

type SP = Record<string, string | string[] | undefined>;
const hasFilters = (q: ListQuery) => !!q.q || q.categories.length + q.brands.length > 0 || q.minPrice !== undefined || q.maxPrice !== undefined;
function titleFor(q: ListQuery): string {
  if (q.q) return `Results for “${q.q}”`;
  return q.categories.length === 1 ? q.categories[0] : 'All products';
}

export function generateMetadata({ searchParams }: { searchParams: SP }): Metadata {
  const q = parseListQuery(searchParams);
  // Faceted / paginated / search URLs are near-infinite: keep them out of the index.
  const noindex = !!q.q || q.categories.length > 1 || q.brands.length > 0 || q.minPrice !== undefined || q.maxPrice !== undefined || q.page > 1;
  return {
    title: titleFor(q),
    robots: noindex ? { index: false, follow: true } : undefined,
    alternates: { canonical: q.categories.length === 1 && !q.q ? `/products?category=${encodeURIComponent(q.categories[0])}` : '/products' },
  };
}

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const query = parseListQuery(searchParams);
  const { data: facets } = await getFacets();
  const crumbs = [{ label: 'Home', href: '/' }, { label: 'Products', href: query.categories.length || query.q ? '/products' : undefined }, ...(query.categories.length === 1 && !query.q ? [{ label: query.categories[0] }] : [])];
  return (
    <div className="container py-5 md:py-8">
      <Breadcrumbs items={crumbs} />
      <h1 className="mt-3 text-2xl md:text-3xl">{titleFor(query)}</h1>
      <div className="mt-6 flex gap-8 lg:mt-8">
        <FilterSidebar facets={facets} query={query} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div className="flex items-center gap-3">
              <MobileFilters facets={facets} query={query} />
              <Suspense fallback={<span className="skeleton inline-block h-4 w-24 rounded" />}><ResultCount query={query} /></Suspense>
            </div>
            <SortSelect query={query} />
          </div>
          <div className="py-4 empty:hidden"><ActiveFilters query={query} /></div>
          {/* Keyed by the query so any filter/sort/page change shows the skeleton immediately. */}
          <Suspense key={JSON.stringify(query)} fallback={<GridSkeleton />}><Results query={query} /></Suspense>
        </div>
      </div>
    </div>
  );
}

// getProductsPage is memoised per request by Next's fetch cache, so calling it from both places costs one fetch.
async function ResultCount({ query }: { query: ListQuery }) {
  const { data } = await getProductsPage(query);
  return data ? <p className="tnum text-sm text-ink-3">{pluralize(data.totalElements, 'item')}</p> : null;
}

async function Results({ query }: { query: ListQuery }) {
  const { data: page, error } = await getProductsPage(query);
  if (error) return <EmptyState icon={ServerCrash} level={2} title="We couldn't load products" body="Something went wrong on our side. Please try again in a moment." action={{ href: hrefFor('/products', query), label: 'Try again' }} />;
  if (!page || page.content.length === 0) {
    const f = hasFilters(query);
    return <EmptyState icon={PackageSearch} level={2} title={f ? 'No products match your filters' : 'No products yet'} body={f ? 'Try removing a filter or searching for something else.' : 'Check back soon - new stock is on its way.'} action={f ? { href: '/products', label: 'Clear all filters' } : undefined} />;
  }
  const stocks = await getStocks(page.content.map((p) => p.id));
  const current = page.page + 1;
  return (
    <>
      <h2 className="sr-only">Product results</h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
        {page.content.map((p, i) => <ProductCard key={p.id} product={p} stock={stocks[p.id]} priority={i < 4} />)}
      </div>
      <Pagination page={current} totalPages={page.totalPages} hrefFor={(n) => hrefFor('/products', { ...query, page: n })} />
    </>
  );
}
