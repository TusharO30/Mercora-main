'use client';
import { useEffect, useState } from 'react';
import http from '@/lib/http';
import type { StockMap } from '@/lib/types';

/** Polls live stock for a set of products (bag / wishlist / retailer view) in a single request. */
export function useStocks(ids: string[], intervalMs = 15_000): StockMap | null {
  const [stocks, setStocks] = useState<StockMap | null>(null);
  const key = [...new Set(ids)].sort().join(',');
  useEffect(() => {
    if (!key) { setStocks({}); return; }
    let cancelled = false;
    const load = () => {
      if (document.hidden) return;
      http.get<StockMap>('/api/v1/inventory/stock', { params: { ids: key } }).then((s) => !cancelled && setStocks(s)).catch(() => undefined);
    };
    load();
    const t = setInterval(load, intervalMs);
    return () => { cancelled = true; clearInterval(t); };
  }, [key, intervalMs]);
  return stocks;
}
