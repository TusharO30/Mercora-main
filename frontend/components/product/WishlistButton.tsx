'use client';
import { Heart } from 'lucide-react';
import { useHydrated } from '@/hooks/useHydrated';
import { toast } from '@/stores/toastStore';
import { useWishlistStore, type WishlistItem } from '@/stores/wishlistStore';

export default function WishlistButton({ item, variant = 'icon', className = '' }: { item: WishlistItem; variant?: 'icon' | 'button'; className?: string }) {
  const hydrated = useHydrated();
  const wished = useWishlistStore((s) => s.items.some((i) => i.id === item.id));
  const toggle = useWishlistStore((s) => s.toggle);
  const active = hydrated && wished;
  const onClick = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    toast.success(toggle(item) ? 'Added to wishlist' : 'Removed from wishlist', item.name);
  };
  if (variant === 'button') {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={`btn-outline ${className}`}>
        <Heart className={`h-[18px] w-[18px] ${active ? 'fill-brand text-brand' : ''}`} aria-hidden />{active ? 'Wishlisted' : 'Wishlist'}
      </button>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-pressed={active} aria-label={active ? `Remove ${item.name} from wishlist` : `Add ${item.name} to wishlist`}
      className={`grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink shadow-sm backdrop-blur transition hover:scale-105 hover:text-brand ${className}`}>
      <Heart className={`h-[18px] w-[18px] ${active ? 'fill-brand text-brand' : ''}`} aria-hidden />
    </button>
  );
}
