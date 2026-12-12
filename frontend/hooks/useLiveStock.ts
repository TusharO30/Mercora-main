'use client';
import { useEffect, useState } from 'react';
import { PUBLIC_API_URL } from '@/lib/site';

/**
 * Live stock for one product over SSE. The server tags events with NAMES (SNAPSHOT, RETAILER_UPDATE, STOCK_CHANGED...);
 * browsers deliver only UNNAMED events to `onmessage`, so named ones need explicit listeners - otherwise the stream
 * connects but the UI never updates. The connection closes while the tab is hidden (SSE connections are the scarcest
 * server resource) and re-opens, with a fresh SNAPSHOT, when it becomes visible again.
 */
const EVENTS = ['SNAPSHOT', 'STOCK_CHANGED', 'RETAILER_UPDATE', 'HOLD_PLACED', 'HOLD_EXPIRED', 'ORDER_CONFIRMED', 'BULK_APPROVED', 'BULK_REJECTED'];

export function useLiveStock(productId: string, initial?: number) {
  const [stock, setStock] = useState<number | undefined>(initial);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    const onData = (ev: MessageEvent) => {
      try { const p = JSON.parse(ev.data); if (typeof p.newAvailableStock === 'number') setStock(p.newAvailableStock); } catch { /* ignore malformed frames */ }
    };
    const open = () => {
      if (source) return;
      source = new EventSource(`${PUBLIC_API_URL}/api/v1/inventory/stream/${productId}`);
      source.onopen = () => setConnected(true);
      source.onerror = () => setConnected(false); // EventSource retries by itself
      source.onmessage = onData;
      EVENTS.forEach((n) => source!.addEventListener(n, onData as EventListener));
    };
    const close = () => { source?.close(); source = null; setConnected(false); };
    const onVis = () => (document.hidden ? close() : open());
    open();
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); close(); };
  }, [productId]);
  return { stock, connected };
}
