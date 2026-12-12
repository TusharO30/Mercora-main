import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { clampQty, mergeLine } from '@/lib/cart-math';
import type { CartLine } from '@/lib/types';
export type { CartLine as CartLineItem };

interface CartState {
  items: CartLine[]; addItem: (l: CartLine) => void; setQuantity: (id: string, q: number) => void; removeItem: (id: string) => void; clear: () => void;
}
export const useCartStore = create<CartState>()(persist((set) => ({
  items: [],
  addItem: (line) => set((s) => ({ items: mergeLine(s.items, line) })),
  setQuantity: (id, q) => set((s) => ({ items: s.items.map((i) => (i.productId === id ? { ...i, quantity: clampQty(q) } : i)) })),
  removeItem: (id) => set((s) => ({ items: s.items.filter((i) => i.productId !== id) })),
  clear: () => set({ items: [] }),
}), { name: 'ecommerce-cart' }));
