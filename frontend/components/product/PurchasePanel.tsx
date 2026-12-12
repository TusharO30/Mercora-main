'use client';
import { Minus, Plus, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLiveStock } from '@/hooks/useLiveStock';
import { MAX_QTY_PER_LINE } from '@/lib/site';
import { stockState } from '@/lib/product';
import type { Product } from '@/lib/types';
import { useCartStore } from '@/stores/cartStore';
import { toast } from '@/stores/toastStore';
import { toCartLine } from './QuickAdd';
import WishlistButton from './WishlistButton';

export function StockLine({ stock, connected }: { stock: number | undefined; connected: boolean }) {
  const state = stockState(stock);
  if (state === 'unknown') return null;
  const cfg = {
    out: { dot: 'bg-danger', text: 'text-danger', label: 'Sold out' },
    low: { dot: 'bg-flash-bright animate-pulse-ring', text: 'text-flash', label: `Only ${stock} left - selling fast` },
    in: { dot: 'bg-success', text: 'text-success', label: 'In stock' },
  }[state];
  return (
    <p className={`flex items-center gap-2 text-sm font-bold ${cfg.text}`} aria-live="polite">
      <span className={`h-2 w-2 rounded-full ${cfg.dot}`} aria-hidden />{cfg.label}
      {connected && <span className="ml-1 rounded bg-surface px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-3">Live</span>}
    </p>
  );
}

export default function PurchasePanel({ product, initialStock }: { product: Product; initialStock?: number }) {
  const { stock, connected } = useLiveStock(product.id, initialStock);
  const addItem = useCartStore((s) => s.addItem);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const soldOut = stockState(stock) === 'out';
  const max = Math.max(1, Math.min(MAX_QTY_PER_LINE, stock ?? MAX_QTY_PER_LINE));
  useEffect(() => setQty((q) => Math.min(q, max)), [max]); // live stock dropped below the chosen quantity
  const add = () => { addItem(toCartLine(product, qty)); setAdded(true); toast.success('Added to bag', `${qty} × ${product.name}`); setTimeout(() => setAdded(false), 1800); };
  return (
    <div>
      <StockLine stock={stock} connected={connected} />
      {!soldOut && (
        <div className="mt-5 flex items-center gap-3">
          <span className="text-sm font-bold text-ink">Qty</span>
          <div className="flex items-center rounded-md border border-line">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity" className="grid h-10 w-10 place-items-center text-ink hover:bg-surface disabled:opacity-40"><Minus className="h-4 w-4" /></button>
            <span className="tnum w-10 text-center text-sm font-bold text-ink" aria-live="polite">{qty}</span>
            <button onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={qty >= max} aria-label="Increase quantity" className="grid h-10 w-10 place-items-center text-ink hover:bg-surface disabled:opacity-40"><Plus className="h-4 w-4" /></button>
          </div>
        </div>
      )}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        {soldOut ? <button disabled className="btn-dark flex-1 py-4">Sold out</button>
          : added ? <Link href="/cart" className="btn-dark flex-1 py-4"><ShoppingBag className="h-[18px] w-[18px]" aria-hidden /> Go to bag</Link>
          : <button onClick={add} className="btn-primary flex-1 py-4"><ShoppingBag className="h-[18px] w-[18px]" aria-hidden /> Add to bag</button>}
        <WishlistButton variant="button" className="flex-1 py-4" item={{ id: product.id, sku: product.sku, name: product.name, brand: product.brand, category: product.category, price: product.price, mrp: product.mrp }} />
      </div>
    </div>
  );
}
