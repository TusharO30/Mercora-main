import { jwtDecode } from 'jwt-decode';

export const SESSION_COOKIE = 'ecommerce_access_token';
/**
 * Mirrors the access token into a cookie so middleware.ts can gate routes before a page renders (middleware cannot
 * read localStorage). The cookie lives exactly as long as the JWT and is Secure on https.
 * NOTE: JS-set, so not HttpOnly. It is only used for route gating; the API authorises every request itself.
 * Moving to a server-set HttpOnly cookie (BFF pattern) is the recommended next hardening step.
 */
export function syncSessionCookie(token: string | null): void {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  if (!token) { document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; SameSite=Lax${secure}`; return; }
  let maxAge = 3600;
  try { maxAge = Math.max(0, Math.floor(jwtDecode<{ exp: number }>(token).exp - Date.now() / 1000)); } catch { /* 1h fallback */ }
  document.cookie = `${SESSION_COOKIE}=${token}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
}
