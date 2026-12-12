'use client';
import { Heart, Home, LayoutGrid, ShoppingBag, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useHydrated } from '@/hooks/useHydrated';
import { totalItems } from '@/lib/cart-math';
import { useAuthStore } from '@/stores/authStore';
import { useCartStore } from '@/stores/cartStore';
import { dashboardPath } from './HeaderActions';

/** Thumb-reach navigation for small screens (hidden from `md` up, and on the focused checkout flow). */
export default function BottomNav() {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const { email, role } = useAuthStore();
  const bag = useCartStore((s) => totalItems(s.items));
  if (pathname.startsWith('/checkout')) return null;
  const items = [
    { href: '/', label: 'Home', icon: Home, on: pathname === '/' },
    { href: '/products', label: 'Shop', icon: LayoutGrid, on: pathname.startsWith('/products') },
    { href: '/wishlist', label: 'Wishlist', icon: Heart, on: pathname.startsWith('/wishlist') },
    { href: '/cart', label: 'Bag', icon: ShoppingBag, on: pathname.startsWith('/cart'), badge: hydrated ? bag : 0 },
    { href: hydrated && email ? dashboardPath(role) : '/login', label: 'Account', icon: User, on: ['/dashboard', '/login', '/register'].some((p) => pathname.startsWith(p)) },
  ];
  return (
    <nav aria-label="Bottom navigation" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white md:hidden">
      <ul className="grid grid-cols-5">
        {items.map(({ href, label, icon: Icon, on, badge }) => (
          <li key={label}>
            <Link href={href} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${on ? 'text-brand' : 'text-ink-3'}`}>
              <span className="relative"><Icon className="h-[22px] w-[22px]" aria-hidden />
                {!!badge && <span className="tnum absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-white">{badge > 99 ? '99+' : badge}</span>}
              </span>{label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
