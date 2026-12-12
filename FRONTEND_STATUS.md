# Frontend rebuild: status of THIS snapshot

This zip is a work-in-progress snapshot. The backend, infrastructure and CI are complete (see `CHANGES.md`).
The storefront in `frontend/` is **partly rebuilt**:

## Done (type-checks clean; 23 unit tests pass)
* Foundation: design tokens (`tailwind.config.js`), global CSS, self-hosted font, image optimisation (5.8 MB -> 1.1 MB), config, Dockerfile-ready `next.config.js`
* Logic: `lib/` (URL-driven query parsing, cart maths, server data layer, browser HTTP client), `stores/`, `hooks/` (live-stock SSE)
* Layout: header with live category nav, mobile drawer, bottom tab bar, footer
* Pages: home (hero, category tiles, "Almost gone" from real stock, brand rail), filterable/sortable/paginated product listing, product page with live stock + JSON-LD
* `scripts/mock-api.mjs`: a stand-in gateway following the real backend contract (`npm run mock`)

## NOT done yet in this snapshot (links to these routes will 404 until added)
* `/cart`, `/checkout`, `/wishlist`, `/login`, `/register`, `/dashboard/[role]` pages and the cart/checkout/auth/dashboard components
  (the ORIGINAL versions of these pages were removed from `frontend/` during the rebuild; they are in `Mercora-hardened.zip` if you need to compare)
* Deployment wiring for the new frontend (Dockerfile rewrite, compose build args / `API_INTERNAL_URL`, k8s probes -> `/api/health`, CI `npm ci` job)
* Browser E2E and accessibility runs for the rebuilt frontend

**If you need a working storefront today, use `Mercora-hardened.zip`** (original frontend + all backend/infra hardening).
To continue this rebuild: `cd frontend && npm install && npm run mock & npm run dev`.
