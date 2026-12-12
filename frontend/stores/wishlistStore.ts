import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '@/lib/types';

export type WishlistItem = Pick<Product, 'id' | 'sku' | 'name' | 'brand' | 'category' | 'price' | 'mrp'>;
interface WishlistState { items: WishlistItem[]; toggle: (i: WishlistItem) => boolean; remove: (id: string) => void }
export const useWishlistStore = create<WishlistState>()(persist((set, get) => ({
  items: [],
  toggle: (item) => {
    const exists = get().items.some((i) => i.id === item.id);
    set((s) => ({ items: exists ? s.items.filter((i) => i.id !== item.id) : [item, ...s.items] }));
    return !exists;
  },
  remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}), { name: 'ecommerce-wishlist' }));
