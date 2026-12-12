import { Lock, ShieldCheck, Timer } from 'lucide-react';
import Link from 'next/link';
import { SITE } from '@/lib/site';
import Logo from '@/components/ui/Logo';

const TRUST = [
  { icon: Timer, title: '5-minute stock hold', body: 'Start checkout and your items are reserved for you - no last-second sell-outs.' },
  { icon: ShieldCheck, title: 'Live inventory', body: 'Stock levels update in real time, so what you see is what is really available.' },
  { icon: Lock, title: 'Secure by design', body: 'Sessions are token-based and every order is verified server-side.' },
];
export default function Footer() {
  const link = 'block text-ink-3 hover:text-brand';
  const h = 'mb-3 text-xs font-extrabold uppercase tracking-wider text-ink';
  return (
    <footer className="mt-16 border-t border-line bg-surface-2 pb-20 md:pb-0">
      <div className="container grid gap-6 py-10 md:grid-cols-3">
        {TRUST.map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><Icon className="h-5 w-5" aria-hidden /></span>
            <div><p className="text-[15px] font-bold text-ink">{title}</p><p className="mt-0.5 text-sm text-ink-3">{body}</p></div>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="container grid gap-10 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div><Logo /><p className="mt-3 max-w-xs text-sm text-ink-3">{SITE.tagline}</p></div>
          <nav aria-label="Shop" className="space-y-2.5 text-sm"><h2 className={h}>Shop</h2>
            <Link className={link} href="/products">All products</Link><Link className={link} href="/products?sort=newest">What&apos;s new</Link><Link className={link} href="/products?sort=price_asc">Price: low to high</Link></nav>
          <nav aria-label="Account" className="space-y-2.5 text-sm"><h2 className={h}>Your account</h2>
            <Link className={link} href="/dashboard/customer">Orders</Link><Link className={link} href="/wishlist">Wishlist</Link><Link className={link} href="/cart">Bag</Link><Link className={link} href="/login">Sign in</Link></nav>
          <nav aria-label="Business" className="space-y-2.5 text-sm"><h2 className={h}>System & Engineering</h2>
            <Link className="block font-semibold text-rose-600 hover:text-rose-700" href="/benchmarks">⚡ 1,100 RPS Load Test Report</Link>
            <Link className={link} href="/register?role=RETAILER">Sell on {SITE.name}</Link><Link className={link} href="/register?role=BULK_BUYER">Bulk buying</Link></nav>
        </div>
      </div>
      <div className="border-t border-line py-4"><p className="container text-center text-xs text-ink-3">© {new Date().getFullYear()} {SITE.name}. All rights reserved.</p></div>
    </footer>
  );
}
