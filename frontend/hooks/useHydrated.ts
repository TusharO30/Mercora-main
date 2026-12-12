'use client';
import { useEffect, useState } from 'react';
/** Persisted stores (localStorage) don't exist during SSR; gate persisted-derived UI behind this to avoid hydration mismatches. */
export function useHydrated(): boolean {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}
