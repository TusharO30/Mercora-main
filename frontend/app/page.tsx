import { ArrowRight, Store } from 'lucide-react';
import Link from 'next/link';
import { getFacets, getProductsPage, getStocks } from '@/lib/api';
import { HERO_SLIDES } from '@/lib/content';
import { LOW_STOCK_THRESHOLD, SITE } from '@/lib/site';
import HeroCarousel from '@/components/product/HeroCarousel';
import ProductImage from '@/components/product/ProductImage';
import ProductRail from '@/components/product/ProductRail';

function SectionTitle({ title, sub, href }: { title: React.ReactNode; sub?: string; href?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div><h2 className="text-xl uppercase tracking-wide md:text-2xl">{title}</h2>{sub && <p className="mt-1 text-sm text-ink-3">{sub}</p>}</div>
      {href && <Link href={href} className="flex shrink-0 items-center gap-1 text-sm font-bold text-brand-dark hover:underline">View all <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
    </div>
  );
}

export default async function HomePage() {
  const [{ data: facets }, { data: latest }] = await Promise.all([getFacets(), getProductsPage({ categories: [], brands: [], sort: 'newest', page: 1, size: 24 })]);
  const products = latest?.content ?? [];
  const stocks = await getStocks(products.map((p) => p.id));
  const justDropped = products.slice(0, 10);
  // Real urgency only: items that genuinely have few units left right now (never a fake countdown).
  const almostGone = products.filter((p) => stocks[p.id] !== undefined && stocks[p.id] > 0 && stocks[p.id] <= LOW_STOCK_THRESHOLD)
    .sort((a, b) => stocks[a.id] - stocks[b.id]).slice(0, 10);
  const tiles = (facets?.categories ?? []).slice(0, 6).map((c) => ({ ...c, sample: products.find((p) => p.category === c.name) }));

  return (
    <>
      <h1 className="sr-only">{SITE.name}: live-stock fashion and gear</h1>
      <HeroCarousel slides={HERO_SLIDES} />

      {tiles.length > 0 && (
        <section aria-labelledby="cats" className="container mt-12 md:mt-16">
          <SectionTitle title={<span id="cats">Shop by category</span>} />
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {tiles.map((c) => (
              <li key={c.name}>
                <Link href={`/products?category=${encodeURIComponent(c.name)}`} className="group block">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-surface">
                    {c.sample && <ProductImage sku={c.sample.sku} alt="" sizes="(min-width:1024px) 16vw, (min-width:640px) 33vw, 50vw" className="transition duration-500 group-hover:scale-105" />}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 via-ink/30 to-transparent p-3 pt-10">
                      <p className="text-sm font-extrabold uppercase tracking-wide text-white">{c.name}</p>
                      <p className="tnum text-xs text-white/80">{c.count} {c.count === 1 ? 'item' : 'items'}</p>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {almostGone.length > 0 && (
        <section aria-labelledby="gone" className="mt-12 bg-flash-soft py-10 md:mt-16 md:py-12">
          <div className="container">
            <SectionTitle title={<span id="gone" className="flex items-center gap-3"><span className="h-2.5 w-2.5 animate-pulse-ring rounded-full bg-flash-bright" aria-hidden />Almost gone</span>} sub="Live stock: these are down to their last few units." href="/products?sort=newest" />
            <ProductRail products={almostGone} stocks={stocks} />
          </div>
        </section>
      )}

      {justDropped.length > 0 ? (
        <section aria-labelledby="new" className="container mt-12 md:mt-16">
          <SectionTitle title={<span id="new">Just dropped</span>} sub="The latest additions to the catalogue." href="/products?sort=newest" />
          <ProductRail products={justDropped} stocks={stocks} />
        </section>
      ) : (
        <section className="container mt-16 text-center"><p className="text-ink-3">The catalogue is empty or temporarily unavailable. Please check back shortly.</p></section>
      )}

      {facets && facets.brands.length > 0 && (
        <section aria-labelledby="brands" className="container mt-12 md:mt-16">
          <SectionTitle title={<span id="brands">Shop by brand</span>} />
          <ul className="flex flex-wrap gap-3">
            {facets.brands.map((b) => (
              <li key={b.name}><Link href={`/products?brand=${encodeURIComponent(b.name)}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-5 py-2.5 text-sm font-bold text-ink transition hover:border-ink">{b.name}<span className="tnum text-xs font-medium text-ink-3">{b.count}</span></Link></li>
            ))}
          </ul>
        </section>
      )}

      <section className="container mt-12 md:mt-16">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-ink p-8 text-white md:flex-row md:items-center md:p-12">
          <div className="max-w-xl">
            <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.2em] text-flash-bright"><Store className="h-4 w-4" aria-hidden /> For retailers</p>
            <h2 className="mt-3 text-2xl text-white md:text-3xl">Sell to shoppers who are ready to buy</h2>
            <p className="mt-3 text-white/70">List products, manage live stock and watch it update for shoppers in real time.</p>
          </div>
          <Link href="/register?role=RETAILER" className="btn shrink-0 bg-white !px-7 !py-3.5 text-ink hover:bg-brand hover:text-white">Start selling</Link>
        </div>
      </section>
    </>
  );
}
