import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CartLine, PlaceOrderResponse } from '@/lib/types';

/**
 * The in-flight checkout for this TAB. `idempotencyKey` is sent as the Idempotency-Key header, so a refresh,
 * a double click or a network retry gets the ORIGINAL order back from the server instead of placing a second one.
 * sessionStorage on purpose: a stock hold is meaningless once the tab is gone.
 */
interface CheckoutState {
  idempotencyKey: string | null; order: PlaceOrderResponse | null; lines: CartLine[];
  begin: (key: string, lines: CartLine[]) => void; placed: (order: PlaceOrderResponse) => void; reset: () => void;
}
export const useCheckoutStore = create<CheckoutState>()(persist((set) => ({
  idempotencyKey: null, order: null, lines: [],
  begin: (idempotencyKey, lines) => set({ idempotencyKey, lines, order: null }),
  placed: (order) => set({ order }),
  reset: () => set({ idempotencyKey: null, order: null, lines: [] }),
}), { name: 'ecommerce-checkout', storage: createJSONStorage(() => sessionStorage) }));
