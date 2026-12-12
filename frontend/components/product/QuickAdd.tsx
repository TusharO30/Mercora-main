'use client';
import { ShoppingBag } from 'lucide-react';
import { toast } from '@/stores/toastStore';
import { useCartStore } from '@/stores/cartStore';
import type { Product } from '@/lib/types';

export function toCartLine(p: Product, quantity = 1) {
  return { productId: p.id, sku: p.sku, name: p.name, brand: p.brand, category: p.category, price: p.price, mrp: p.mrp, quantity };
}
export default function QuickAdd({ product, className = '' }: { product: Product; className?: string }) {
  const addItem = useCartStore((s) => s.addItem);
  return (
    <button type="button" onClick={() => { addItem(toCartLine(product)); toast.success('Added to bag', product.name); }}
      className={`flex w-full items-center justify-center gap-2 rounded bg-white py-2.5 text-xs font-bold uppercase tracking-wide text-ink shadow-card transition hover:bg-ink hover:text-white ${className}`}>
      <ShoppingBag className="h-4 w-4" aria-hidden /> Add to bag
    </button>
  );
}
