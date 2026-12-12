'use client';

import Link from 'next/link';
import { ArrowRight, Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useWishlistStore } from '@/stores/wishlistStore';
import { useCartStore } from '@/stores/cartStore';
import { useStocks } from '@/hooks/useStocks';
import { formatCurrency } from '@/lib/format';
import { toast } from '@/stores/toastStore';

export default function WishlistPage() {
  const { items, remove } = useWishlistStore();
  const addItem = useCartStore((s) => s.addItem);
  const stocks = useStocks(items.map((i) => i.id));

  const handleMoveToBag = (item: (typeof items)[0]) => {
    addItem({
      productId: item.id,
      sku: item.sku,
      name: item.name,
      brand: item.brand,
      category: item.category,
      price: item.price,
      mrp: item.mrp,
      quantity: 1,
    });
    remove(item.id);
    toast.success('Moved to bag', item.name);
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-surface text-ink-3">
          <Heart className="h-8 w-8" />
        </div>
        <h1 className="mt-6 font-display text-2xl font-bold tracking-tight text-ink">
          Your wishlist is empty
        </h1>
        <p className="mt-2 text-sm text-ink-2">
          Save items you have your eye on so you can track live stock and prices during flash sales.
        </p>
        <Link
          href="/products"
          className="mt-8 inline-flex items-center gap-2 rounded-lg bg-brand px-6 py-3 text-sm font-bold text-white transition hover:bg-brand-hover"
        >
          Explore catalog
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="flex items-center justify-between border-b border-line pb-6">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            My Wishlist
          </h1>
          <p className="mt-1 text-sm text-ink-2">
            {items.length} saved {items.length === 1 ? 'item' : 'items'}
          </p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => {
          const liveStock = stocks ? stocks[item.id] : undefined;
          const isSoldOut = liveStock !== undefined && liveStock <= 0;
          const isLowStock = liveStock !== undefined && liveStock > 0 && liveStock < 5;

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-line bg-surface/60 p-4 shadow-sm hover:shadow-md transition"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-ink-3">
                    {item.brand || item.sku}
                  </span>
                  <button
                    onClick={() => remove(item.id)}
                    aria-label="Remove from wishlist"
                    className="p-1 text-ink-3 hover:text-danger transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <Link
                  href={`/products/${item.id}`}
                  className="mt-2 block font-bold text-ink hover:text-brand transition line-clamp-2 text-sm"
                >
                  {item.name}
                </Link>

                <div className="mt-2 flex items-baseline gap-2">
                  <span className="tnum font-bold text-ink">
                    {formatCurrency(item.price)}
                  </span>
                  {item.mrp && item.mrp > item.price && (
                    <span className="tnum text-xs text-ink-3 line-through">
                      {formatCurrency(item.mrp)}
                    </span>
                  )}
                </div>

                <div className="mt-2">
                  {isSoldOut ? (
                    <span className="rounded bg-danger/10 px-2 py-0.5 text-[10px] font-bold text-danger">
                      Sold out
                    </span>
                  ) : isLowStock ? (
                    <span className="rounded bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      Only {liveStock} left
                    </span>
                  ) : liveStock !== undefined ? (
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      In stock ({liveStock})
                    </span>
                  ) : (
                    <span className="text-[10px] text-ink-3">Checking stock…</span>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-line">
                <button
                  onClick={() => handleMoveToBag(item)}
                  disabled={isSoldOut}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white transition hover:bg-brand-hover disabled:opacity-50"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  {isSoldOut ? 'Out of stock' : 'Move to bag'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
