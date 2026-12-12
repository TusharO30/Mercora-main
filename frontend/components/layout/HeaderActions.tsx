'use client';
import { Heart, LayoutDashboard, LogOut, PackageSearch, ShoppingBag, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useHydrated } from '@/hooks/useHydrated';
import { totalItems } from '@/lib/cart-math';
import { useAuthStore } from '@/stores/authStore';
import { useCartStore } from '@/stores/cartStore';
import { useWishlistStore } from '@/stores/wishlistStore';

export const dashboardPath = (role: string | null) => `/dashboard/${(role ?? 'customer').toLowerCase().replace('_', '-')}`;

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span className="tnum absolute -right-2 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-white">{n > 99 ? '99+' : n}</span>;
}
const itemCls = 'group relative flex flex-col items-center gap-1 rounded-md px-2 py-1 text-ink hover:text-brand focus-visible:text-brand';

export default function HeaderActions() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const router = useRouter();
  const { email, role, logout } = useAuthStore();
  const bag = useCartStore((s) => totalItems(s.items));
  const wish = useWishlistStore((s) => s.items.length);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const loggedIn = hydrated && !!email;

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);

  const row = 'flex items-center gap-2.5 rounded px-1 py-2 text-sm text-ink-2 hover:text-brand';
  return (
    <div className="ml-auto flex items-center gap-1 sm:gap-3 md:ml-0">
      <div className="relative hidden md:block" ref={ref}>
        <button className={itemCls} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label="Profile, account menu">
          <User className="h-[22px] w-[22px]" aria-hidden /><span className="text-[11px] font-bold">Profile</span>
        </button>
        {open && (
          <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-64 animate-fade-up rounded-lg border border-line bg-white p-4 shadow-pop">
            {loggedIn ? (
              <>
                <p className="text-sm font-bold text-ink">Hello!</p>
                <p className="truncate text-[13px] text-ink-3">{email}</p>
                <hr className="my-3 border-line" />
                <Link role="menuitem" href={dashboardPath(role)} className={row}><LayoutDashboard className="h-4 w-4" aria-hidden /> Dashboard</Link>
                <Link role="menuitem" href="/dashboard/customer" className={row}><PackageSearch className="h-4 w-4" aria-hidden /> My orders</Link>
                <hr className="my-3 border-line" />
                <button role="menuitem" onClick={() => { logout(); setOpen(false); router.push('/'); }} className="flex w-full items-center gap-2.5 rounded px-1 py-2 text-sm font-semibold text-ink hover:text-brand"><LogOut className="h-4 w-4" aria-hidden /> Sign out</button>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-ink">Welcome</p>
                <p className="text-[13px] text-ink-3">To access your bag, orders and wishlist</p>
                <div className="mt-3 flex gap-2">
                  <Link role="menuitem" href="/login" className="btn-primary flex-1 !px-3 !py-2.5 text-xs">Sign in</Link>
                  <Link role="menuitem" href="/register" className="btn-outline flex-1 !px-3 !py-2.5 text-xs">Sign up</Link>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <Link href="/wishlist" className={`${itemCls} hidden md:flex`} aria-label={`Wishlist${hydrated && wish ? `, ${wish} items` : ''}`}>
        <span className="relative"><Heart className="h-[22px] w-[22px]" aria-hidden />{hydrated && <Badge n={wish} />}</span><span className="text-[11px] font-bold">Wishlist</span>
      </Link>
      <Link href="/cart" className={itemCls} aria-label={`Bag${hydrated && bag ? `, ${bag} items` : ''}`}>
        <span className="relative"><ShoppingBag className="h-[22px] w-[22px]" aria-hidden />{hydrated && <Badge n={bag} />}</span><span className="text-[11px] font-bold">Bag</span>
      </Link>
    </div>
  );
}
