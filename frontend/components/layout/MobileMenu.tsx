'use client';
import { ChevronRight, LayoutDashboard, LogIn, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useHydrated } from '@/hooks/useHydrated';
import { useAuthStore } from '@/stores/authStore';
import { SITE } from '@/lib/site';
import Logo from '@/components/ui/Logo';
import { dashboardPath } from './HeaderActions';

export default function MobileMenu({ categories }: { categories: string[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const hydrated = useHydrated();
  const { email, role } = useAuthStore();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', key); };
  }, [open]);
  const row = 'flex items-center justify-between border-b border-line px-5 py-4 text-[15px] font-semibold text-ink active:bg-surface';
  const chev = <ChevronRight className="h-4 w-4 text-ink-4" />;
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Open menu" className="-ml-2 rounded-md p-2 text-ink xl:hidden"><Menu className="h-6 w-6" /></button>
      {open && (
        <div className="fixed inset-0 z-[60] xl:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm animate-slide-in flex-col overflow-y-auto bg-white shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-5 py-4"><Logo /><button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded p-1 text-ink"><X className="h-6 w-6" /></button></div>
            <Link href={hydrated && email ? dashboardPath(role) : '/login'} className="flex items-center gap-3 bg-surface px-5 py-4">
              {hydrated && email ? <LayoutDashboard className="h-5 w-5 text-brand" /> : <LogIn className="h-5 w-5 text-brand" />}
              <span className="min-w-0"><span className="block text-sm font-bold text-ink">{hydrated && email ? 'My dashboard' : 'Login / Sign up'}</span><span className="block truncate text-xs text-ink-3">{hydrated && email ? email : `Access your ${SITE.name} account`}</span></span>
            </Link>
            <nav aria-label="Shop by category">
              <p className="px-5 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-ink-3">Shop</p>
              <Link href="/products" className={row}>All products {chev}</Link>
              {categories.map((c) => <Link key={c} href={`/products?category=${encodeURIComponent(c)}`} className={row}>{c} {chev}</Link>)}
            </nav>
            <nav aria-label="Account" className="mt-2">
              <p className="px-5 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-ink-3">Account</p>
              <Link href="/wishlist" className={row}>Wishlist {chev}</Link>
              <Link href="/cart" className={row}>Bag {chev}</Link>
              <Link href="/register?role=RETAILER" className={row}>Sell on {SITE.name} {chev}</Link>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
