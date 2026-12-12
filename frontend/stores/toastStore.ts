import { create } from 'zustand';
export type ToastTone = 'success' | 'error' | 'info';
export interface Toast { id: number; tone: ToastTone; title: string; description?: string }
interface ToastState { toasts: Toast[]; push: (t: Omit<Toast, 'id'>, ttlMs?: number) => void; dismiss: (id: number) => void }
let nextId = 1;
export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  push: (t, ttlMs = 3500) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] })); // at most 3 on screen
    if (typeof window !== 'undefined') window.setTimeout(() => get().dismiss(id), ttlMs);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
export const toast = {
  success: (title: string, description?: string) => useToastStore.getState().push({ tone: 'success', title, description }),
  error: (title: string, description?: string) => useToastStore.getState().push({ tone: 'error', title, description }, 5000),
  info: (title: string, description?: string) => useToastStore.getState().push({ tone: 'info', title, description }),
};
