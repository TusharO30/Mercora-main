import { Zap } from 'lucide-react';
import Link from 'next/link';
import { getFacets } from '@/lib/api';
import Logo from '@/components/ui/Logo';
import HeaderActions from './HeaderActions';
import MobileMenu from './MobileMenu';
import SearchBar from './SearchBar';

// A distinct hover underline per nav item: the signature detail of this navigation pattern.
const UNDERLINES = ['#EE5F73', '#FB56C1', '#F26A10', '#0DB7AF', '#14CDA8', '#7C5CFF'];

export default async function Header() {
  const { data: facets } = await getFacets();
  const categories = (facets?.categories ?? []).slice(0, 6).map((c) => c.name);
  return (
    <>
      <aside aria-label="Store announcement" className="bg-ink text-white">
        <div className="container flex items-center justify-between py-1.5 text-xs font-medium">
          <p className="flex items-center gap-2">
            <Zap className="h-3.5 w-3.5 shrink-0 text-flash-bright" fill="currentColor" strokeWidth={0} aria-hidden />
            <span>Live inventory on every item · Your bag is held for 5 minutes at checkout</span>
          </p>
          <Link
            href="/benchmarks"
            className="hidden sm:flex items-center gap-1.5 rounded-full bg-slate-800/90 hover:bg-slate-700 text-emerald-400 px-2.5 py-0.5 text-[11px] font-bold tracking-wide transition-all border border-emerald-500/30"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            ⚡ 1,100 RPS Report
          </Link>
        </div>
      </aside>
      <header className="sticky top-0 z-40 bg-white shadow-header">
        <div className="container flex h-16 items-center gap-3 md:h-20 md:gap-8">
          <MobileMenu categories={categories} />
          <Logo />
          <nav aria-label="Primary" className="hidden h-full items-stretch gap-6 xl:flex">
            {categories.map((c, i) => (
              <Link key={c} href={`/products?category=${encodeURIComponent(c)}`} style={{ ['--u' as string]: UNDERLINES[i % UNDERLINES.length] }}
                className="flex items-center border-b-[4px] border-transparent pt-1 text-[13px] font-bold uppercase tracking-wide text-ink transition-colors hover:border-[var(--u)] focus-visible:border-[var(--u)]">{c}</Link>
            ))}
            {categories.length === 0 && <Link href="/products" className="flex items-center border-b-[4px] border-transparent pt-1 text-[13px] font-bold uppercase tracking-wide text-ink hover:border-brand-bright">Shop</Link>}
          </nav>
          <SearchBar className="mx-auto hidden max-w-xl flex-1 md:block" />
          <HeaderActions />
        </div>
        <div className="px-4 pb-3 md:hidden"><SearchBar /></div>
      </header>
    </>
  );
}
