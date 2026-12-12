import { jwtDecode } from 'jwt-decode';
import { NextRequest, NextResponse } from 'next/server';

interface Decoded { roles: string[]; exp: number }
const COOKIE = 'ecommerce_access_token';
const DASHBOARD: Record<string, string> = { ADMIN: 'admin', RETAILER: 'retailer', BULK_BUYER: 'bulk-buyer', CUSTOMER: 'customer' };

function toLogin(req: NextRequest, clear: boolean) {
  const url = new URL('/login', req.url);
  url.searchParams.set('redirect', req.nextUrl.pathname);
  const res = NextResponse.redirect(url);
  if (clear) res.cookies.delete(COOKIE);
  return res;
}
/**
 * Route gating for /checkout and /dashboard/*: a UX guard (no flash of a protected page). The API remains the real
 * authority and re-validates the token on every request. The token is mirrored to a cookie by AuthProvider because
 * middleware cannot read localStorage.
 */
export function middleware(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
  if (!token) return toLogin(req, false);
  try {
    const d = jwtDecode<Decoded>(token);
    if (d.exp * 1000 < Date.now()) return toLogin(req, true);
    if (req.nextUrl.pathname.startsWith('/dashboard/')) {
      const requested = req.nextUrl.pathname.split('/')[2];
      const role = d.roles?.[0];
      const allowed = DASHBOARD[role] ?? 'customer';
      if (requested !== allowed && role !== 'ADMIN') return NextResponse.redirect(new URL(`/dashboard/${allowed}`, req.url));
    }
  } catch { return toLogin(req, true); }
  return NextResponse.next();
}
export const config = { matcher: ['/checkout/:path*', '/dashboard/:path*'] };
