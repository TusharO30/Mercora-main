import { NextResponse } from 'next/server';
// Liveness/readiness for containers and load balancers. Deliberately does NOT call the backend: a backend outage
// must not cause the storefront pods to be restarted.
export const dynamic = 'force-dynamic';
export function GET() { return NextResponse.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } }); }
