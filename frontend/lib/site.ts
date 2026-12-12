/** Storefront-wide constants, driven by env so a rebrand / re-currency needs no code change. */
export const SITE = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || 'Mercora',
  tagline: 'Live-stock fashion & gear. Held for you at checkout.',
  url: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  currency: process.env.NEXT_PUBLIC_CURRENCY || 'USD',
  locale: process.env.NEXT_PUBLIC_LOCALE || 'en-US',
} as const;

/** Browser -> gateway. Inlined at build time (NEXT_PUBLIC_*). */
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080';

/**
 * Next.js server -> gateway. Read at RUNTIME so one image works in every environment. Inside Docker/Kubernetes
 * this MUST be the internal DNS name: `localhost` there is the frontend container itself.
 */
export function serverApiUrl(): string {
  return process.env.API_INTERNAL_URL || PUBLIC_API_URL;
}

/** Hold window on the Inventory Service. Mirrors InventoryLuaScript.CHECKOUT_HOLD_TTL_SECONDS. */
export const HOLD_SECONDS = 300;
/** At or below this many units we show urgency ("Only N left"). */
export const LOW_STOCK_THRESHOLD = 10;
/** Per-line quantity ceiling in the bag. */
export const MAX_QTY_PER_LINE = 10;
