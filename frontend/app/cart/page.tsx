'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, ShieldCheck, Zap } from 'lucide-react';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { useCheckoutStore } from '@/stores/checkoutStore';
import { useStocks } from '@/hooks/useStocks';
import { totalPrice, totalMrp, totalDiscount, totalItems } from '@/lib/cart-math';
import { formatCurrency } from '@/lib/format';
import http from '@/lib/http';

export default function CartPage() {
  const { items, removeItem, setQuantity, clear } = useCartStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated());
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const productIds = items.map((i) => i.productId);
  const stocks = useStocks(productIds, 10_000);

  const subtotal = totalPrice(items);
  const mrpTotal = totalMrp(items);
  const discountTotal = totalDiscount(items);
  const count = totalItems(items);

  const handleCheckout = async () => {
    if (!isAuthenticated) {
      router.push('/login?redirect=/checkout');
      return;
    }
    setSyncing(true);
    setError(null);
    try {
      // 1. Sync client items to server-side Redis cart
      for (const item of items) {
        await http.post('/api/v1/cart/items', {
          productId: item.productId,
          quantity: item.quantity,
        });
      }

      // 2. Initialise checkout store with idempotency key
      const idempotencyKey = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      useCheckoutStore.getState().begin(idempotencyKey, items);

      // 3. Move directly to checkout
      router.push('/checkout');
    } catch (e: any) {
      setError(e.message || 'Could not synchronize cart. Please try again.');
    } finally {
      setSyncing(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-surface text-ink-3">
          <ShoppingBag className="h-8 w-8" />
        </div>
        <h1 className="mt-6 font-display text-2xl font-bold tracking-tight text-ink">
          Your shopping bag is empty
        </h1>
        <p className="mt-2 text-sm text-ink-2">
          Nothing held yet — browse our live flash-sale catalog to discover available products.
        </p>
        <Link
          href="/products"
          className="mt-8 inline-flex items-center gap-2 rounded-lg bg-brand px-6 py-3 text-sm font-bold text-white transition hover:bg-brand-hover"
        >
          Browse catalog
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-6">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Shopping Bag
          </h1>
          <p className="mt-1 text-sm text-ink-2">
            {count} {count === 1 ? 'item' : 'items'} ready for checkout. Inventory is held for 5 minutes once checkout begins.
          </p>
        </div>
        <button
          onClick={clear}
          className="self-start text-xs font-semibold text-ink-3 hover:text-danger hover:underline transition sm:self-auto"
        >
          Clear bag
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Cart items list */}
        <div className="lg:col-span-8 divide-y divide-line rounded-xl border border-line bg-surface/50">
          {items.map((item) => {
            const liveStock = stocks ? stocks[item.productId] : undefined;
            const isSoldOut = liveStock !== undefined && liveStock <= 0;
            const isLowStock = liveStock !== undefined && liveStock > 0 && liveStock < 5;

            return (
              <div key={item.productId} className="flex flex-col sm:flex-row sm:items-center justify-between p-5 gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs uppercase text-ink-3 tracking-wider">
                      {item.brand || item.sku}
                    </span>
                    {isSoldOut ? (
                      <span className="rounded bg-danger/10 px-2 py-0.5 text-[11px] font-bold text-danger">
                        Sold Out
                      </span>
                    ) : isLowStock ? (
                      <span className="rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                        Only {liveStock} left
                      </span>
                    ) : null}
                  </div>
                  <Link
                    href={`/products/${item.productId}`}
                    className="mt-1 block font-bold text-ink hover:text-brand transition truncate text-base"
                  >
                    {item.name}
                  </Link>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="tnum font-bold text-ink">
                      {formatCurrency(item.price)}
                    </span>
                    {item.mrp && item.mrp > item.price && (
                      <span className="tnum text-xs text-ink-3 line-through">
                        {formatCurrency(item.mrp)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-6">
                  {/* Quantity controls */}
                  <div className="flex items-center rounded-lg border border-line bg-surface">
                    <button
                      onClick={() => setQuantity(item.productId, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      aria-label="Decrease quantity"
                      className="grid h-8 w-8 place-items-center text-ink hover:bg-line/30 disabled:opacity-30 transition"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="tnum w-9 text-center text-xs font-bold text-ink">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => setQuantity(item.productId, item.quantity + 1)}
                      disabled={liveStock !== undefined && item.quantity >= liveStock}
                      aria-label="Increase quantity"
                      className="grid h-8 w-8 place-items-center text-ink hover:bg-line/30 disabled:opacity-30 transition"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Line Total */}
                  <div className="text-right min-w-[5rem]">
                    <p className="tnum font-mono text-sm font-bold text-ink">
                      {formatCurrency(item.price * item.quantity)}
                    </p>
                  </div>

                  {/* Remove */}
                  <button
                    onClick={() => removeItem(item.productId)}
                    aria-label="Remove item"
                    className="p-1 text-ink-3 hover:text-danger transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Order Summary & Checkout Card */}
        <div className="lg:col-span-4 rounded-xl border border-line bg-surface/70 p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-ink">Order Summary</h2>

          <div className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between text-ink-2">
              <span>Items Total ({count})</span>
              <span className="tnum font-mono text-ink">{formatCurrency(subtotal + discountTotal)}</span>
            </div>

            {discountTotal > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                <span>Discount Savings</span>
                <span className="tnum font-mono">-{formatCurrency(discountTotal)}</span>
              </div>
            )}

            <div className="flex justify-between text-ink-2">
              <span>Estimated Shipping</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 uppercase text-xs">Free</span>
            </div>

            <div className="border-t border-line pt-4 flex justify-between items-baseline">
              <span className="font-display font-bold text-base text-ink">Total Payable</span>
              <span className="tnum font-mono text-2xl font-black text-ink">
                {formatCurrency(subtotal)}
              </span>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-lg bg-danger/10 p-3 text-xs font-semibold text-danger">
              {error}
            </div>
          )}

          <button
            onClick={handleCheckout}
            disabled={syncing}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-6 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-hover disabled:opacity-60"
          >
            {syncing ? (
              'Securing Hold…'
            ) : (
              <>
                <Zap className="h-4 w-4" />
                Proceed to Checkout
              </>
            )}
          </button>

          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-ink-3">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>5-minute zero-race stock hold on order start</span>
          </div>
        </div>
      </div>
    </div>
  );
}
