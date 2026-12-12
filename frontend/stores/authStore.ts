import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { jwtDecode } from 'jwt-decode';
import { syncSessionCookie } from '@/lib/session';
import type { Role } from '@/lib/types';
export type { Role };

interface Decoded { sub: string; userId: string; roles: Role[]; exp: number }
interface AuthState {
  accessToken: string | null; email: string | null; userId: string | null; role: Role | null;
  login: (token: string) => void; logout: () => void; isAuthenticated: () => boolean;
}
export function isTokenExpired(token: string): boolean {
  try { return jwtDecode<Decoded>(token).exp * 1000 <= Date.now(); } catch { return true; }
}
export const useAuthStore = create<AuthState>()(persist((set, get) => ({
  accessToken: null, email: null, userId: null, role: null,
  login: (accessToken) => {
    const d = jwtDecode<Decoded>(accessToken);
    set({ accessToken, email: d.sub, userId: d.userId, role: d.roles?.[0] ?? null });
    syncSessionCookie(accessToken);
  },
  logout: () => {
    set({ accessToken: null, email: null, userId: null, role: null });
    syncSessionCookie(null);
  },
  isAuthenticated: () => { const t = get().accessToken; return !!t && !isTokenExpired(t); },
}), {
  name: 'ecommerce-auth',
  onRehydrateStorage: () => (state) => {
    if (state?.accessToken) syncSessionCookie(state.accessToken);
  },
}));
