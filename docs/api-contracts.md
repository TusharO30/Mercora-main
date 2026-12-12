# API Contracts

All requests go through the gateway at `http://localhost:8080` (or your
ingress host in production). Direct service ports are listed for local
debugging only.

## User Service (`:8081`)

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/api/v1/auth/register` | none | `{email, password, fullName, role}` → `role` ∈ `ADMIN\|CUSTOMER\|RETAILER\|BULK_BUYER` |
| POST | `/api/v1/auth/login` | none | `{email, password}` |
| GET | `/api/v1/auth/me` | Bearer | — |

Both `register` and `login` return
`{accessToken, tokenType: "Bearer", expiresInSeconds, email, role}`.

## Product Service (`:8083`)

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/api/v1/products` | Bearer, ADMIN\|RETAILER | `{sku, name, description, category, price}` |
| GET | `/api/v1/products/{id}` | none | — (cached, 5-min TTL) |
| PUT | `/api/v1/products/{id}` | Bearer, ADMIN\|RETAILER | partial `{name?, description?, category?, price?}` |
| DELETE | `/api/v1/products/{id}` | Bearer, ADMIN\|RETAILER | — (soft delete / deactivate) |
| GET | `/api/v1/products/search?q=&category=` | none | — |

## Inventory Service (`:8082`)

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/api/v1/inventory/hold` | none* | `{productId, userId, quantity}` — atomic Lua checkout hold, 5-min TTL |
| POST | `/api/v1/inventory/bulk-lock` | none* | `{productId, userId, quantity}` — atomic Lua bulk lock, 2h TTL |
| POST | `/api/v1/inventory/release` | none* | `{productId, userId, quantity, returnStock}` |
| PUT | `/api/v1/inventory/{productId}/stock?quantity=N` | Bearer, ADMIN\|RETAILER | — retailer correction, optimistic lock |

\* Identity is carried in the request body rather than the JWT for these
three, since Order Service (not the end user's browser) is the direct
caller in the checkout flow. The gateway still requires a valid session to
reach `/release`/`/bulk-lock`'s callers upstream; `/hold` and `/release`
are on the gateway's public-path allowlist specifically so Order Service's
server-to-server calls don't need to forward a user's token.

## Order Service (`:8084`)

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/api/v1/cart/items` | Bearer | `{productId, quantity}` |
| GET | `/api/v1/cart` | Bearer | — |
| DELETE | `/api/v1/cart/items/{productId}` | Bearer | — |
| POST | `/api/v1/orders` | Bearer | — places order from server-side cart |
| GET | `/api/v1/orders/{orderId}` | Bearer | — |
| GET | `/api/v1/orders/mine` | Bearer | — |
| POST | `/api/v1/orders/{orderId}/cancel` | Bearer | — |

`PlaceOrderResponse`: `{orderId, status, totalAmount, items[], createdAt, holdExpiresAt}`.

### Bulk orders (Order Service, `:8084`)

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/api/v1/bulk-orders` | Bearer, BULK_BUYER\|ADMIN | `{productId, quantity}` — places a 2h Redis lock via Inventory Service, then records a `PENDING_APPROVAL` row |
| GET | `/api/v1/bulk-orders/mine` | Bearer, BULK_BUYER\|ADMIN | — |
| GET | `/api/v1/bulk-orders?status=PENDING_APPROVAL` | Bearer, ADMIN | — |
| POST | `/api/v1/bulk-orders/{id}/approve` | Bearer, ADMIN | — consumes the lock (stock stays deducted) |
| POST | `/api/v1/bulk-orders/{id}/reject` | Bearer, ADMIN | — returns the held stock |

## Payment Service (`:8085`)

| Method | Path | Auth | Body |
|---|---|---|---|
| POST | `/api/v1/payments/webhook` | none (would be signature-verified) | `{providerReference, status}` |
| GET | `/api/v1/payments/order/{orderId}` | Bearer | — |

## AI Service (`:8000`)

| Method | Path | Body |
|---|---|---|
| POST | `/recommendations` | `{user_id, limit?}` |
| POST | `/dynamic-price` | `{product_id, base_price, current_stock, views_last_hour?, purchases_last_hour?}` |
| POST | `/fraud-check` | `{order_id, user_id, amount, item_count, account_age_days, shipping_country?, billing_country?, orders_last_24h?}` |
| GET | `/health` | — |

Interactive Swagger UI is available at `http://localhost:8000/docs`
(FastAPI generates this automatically from the Pydantic models in
`app/models/schemas.py`).

## Error format

All Java services return errors as:
```json
{"timestamp": "...", "status": 409, "error": "Conflict", "message": "..."}
```

---

## Storefront catalogue & live stock (added in step 2)

All routes below go through the gateway.

### `GET /api/v1/products` (public)
Filtered, sorted, paginated listing in one query.

| Param | Notes |
|---|---|
| `q` | text search over name, brand, category (case-insensitive substring; `%` and `_` are matched literally). Max 80 chars. |
| `category`, `brand` | repeatable (`?category=A&category=B`). Max 20 values each. |
| `minPrice`, `maxPrice` | inclusive; an inverted range is swapped, negatives ignored. |
| `retailerId` | scope to one seller (retailer dashboard). |
| `sort` | `recommended` (default) \| `newest` \| `price_asc` \| `price_desc`. Unknown values fall back to `recommended`. |
| `page` (0-based), `size` | `size` default 12, max 100. |

Response: `{ content: ProductResponse[], page, size, totalElements, totalPages }`.
`ProductResponse` now includes `brand` and `mrp` (list price; a discount exists only when `mrp > price`).
Cached `public, max-age=15, stale-while-revalidate=30`.

### `GET /api/v1/products/facets` (public)
`{ categories: [{name, count}], brands: [{name, count}], priceRange: {min, max} }` for active products. Cached 60 s per instance.

### `GET /api/v1/products/{id}` (public)
Returns **404 for deactivated products** (previously returned them).

### `PUT /api/v1/products/{id}`, `DELETE /api/v1/products/{id}`
Now **owner-or-admin only** (403 otherwise). Previously any retailer could modify any product.

### `GET /api/v1/inventory/stock?ids=<uuid>,<uuid>,...` (public)
Live (sellable) stock for up to 100 products in one call: `{ "<productId>": 12, ... }`. Unknown/malformed ids are omitted. Cached 2 s.

### `GET /api/v1/inventory/stream/{productId}` (public, SSE)
Now begins with a `SNAPSHOT` event carrying the current live stock. Subsequent events are **named** (`event: RETAILER_UPDATE`, `STOCK_CHANGED`, ...). Browsers only deliver *named* SSE events to `addEventListener(name, ...)`, not to `onmessage`, so clients must register a listener per event name.
`STOCK_CHANGED` (from holds) is coalesced to at most one event per product per second.

### `PUT /api/v1/cart` (authenticated)
Body `{ "items": [{ "productId", "quantity" }] }`. **Replaces** the whole cart atomically and is idempotent (safe to retry). Duplicates are merged; quantity is clamped to 100 per line and 50 lines.

---

## Checkout hardening (internal and client-visible changes)

### `POST /api/v1/orders` - `Idempotency-Key` header (optional, recommended)
8-64 chars of `[A-Za-z0-9_-]`. The same key from the same user returns the **original order** (HTTP 201 with the same
`orderId`) instead of placing a second one, so a client that timed out can retry safely. A request with a key that is
still being processed gets `409`; a malformed key gets `400`. A failed attempt releases its key so the client can retry.
Keys are remembered for 24 hours.

### `POST /api/v1/inventory/hold-batch` (internal: order-service -> inventory-service; NOT routed by the gateway)
Holds a whole cart atomically (all lines or none). Body `{ userId, requestId, items:[{productId, quantity}] }`.
`requestId` makes retries safe (a replay answers `status: "REPLAY"` without deducting again, but only while the holds it
created still exist). Failures return `409` (`INSUFFICIENT_STOCK` / `ALREADY_HELD`, with `failedProductId`) or `400`.

### `GET /api/v1/products/prices?ids=<uuid>,...` (public, never cached)
`{ "<productId>": 19.99 }` for ACTIVE products among up to 100 ids. Absent id = unavailable. Used by checkout.

### Events
`order-events` messages no longer carry a Java class-name header, and `occurredAt` is now exactly the order's
`created_at` (previously a later timestamp, which could never satisfy the payments -> orders foreign key).
