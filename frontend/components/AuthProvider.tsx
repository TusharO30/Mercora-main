'use client';
import { useEffect } from 'react';
import { jwtDecode } from 'jwt-decode';
import { isTokenExpired, useAuthStore } from '@/stores/authStore';
import { syncSessionCookie } from '@/lib/session';

/** Mirrors the token into a cookie (for middleware route-gating) and signs the user out the moment it expires. */
export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const logout = useAuthStore((s) => s.logout);
  useEffect(() => {
    if (accessToken && isTokenExpired(accessToken)) { logout(); return; }
    syncSessionCookie(accessToken);
    if (!accessToken) return;
    try {
      const msLeft = jwtDecode<{ exp: number }>(accessToken).exp * 1000 - Date.now();
      const t = setTimeout(logout, Math.min(Math.max(msLeft, 0), 2 ** 31 - 1)); // setTimeout overflows past ~24.8 days
      return () => clearTimeout(t);
    } catch { logout(); }
  }, [accessToken, logout]);
  return <>{children}</>;
}
