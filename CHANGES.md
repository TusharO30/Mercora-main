# Changes: steps 1-2 plus production hardening

Step 1: security and correctness fixes. Step 2: catalogue and live-stock API. Then: production hardening (last section).
NOT in this drop: the frontend redesign.

> **If you downloaded an earlier zip:** its `inventory-service/src/main/resources/application.yml` has a duplicate `endpoint:` key, which Spring Boot rejects at startup. This drop fixes it (and `testing/ci/yamlstrict.py` now guards against it in CI).

## How this was verified (read this first)
- Maven Central was unreachable and there was no Docker, so **nothing was compiled with Maven or run against
  Postgres/Redis/Kafka**. Verification was:
  - Java **parse-level syntax check** of all six services (catches syntax errors, not missing symbols or wrong types).
  - **52 pure-Java unit tests actually executed and passing** (see the last section for what else ran for real).
  - YAML parse of every service config and docker-compose.
- Existing Mockito tests (`OrderServiceTest`, `PaymentServiceTest`, `AuthServiceTest`) were **updated but not run**.
- Please run `mvn verify` before merging. Expect to fix small compile-level issues; none are known.

## Security fixes
| Issue | Fix |
|---|---|
| Anyone could register with `role: ADMIN` | `AuthService` only allows CUSTOMER / RETAILER / BULK_BUYER (403 otherwise) + tests |
| `POST /api/v1/inventory/hold` was public through the gateway, with a client-supplied `userId` | Removed from gateway public paths **and** unrouted: gateway now forwards only `/stream/**`, `/stock`, `/{id}/stock` |
| Any user could read or cancel any order | `OrderAccessPolicy`: owner or admin only (403) |
| Payment webhook trusted any caller | HMAC-SHA256 over the raw body in `X-Webhook-Signature`; 401 if missing/invalid |
| `@PreAuthorize` denials returned 500 | `AccessDeniedException` handled as 403 in all 5 services |
| Rate limit 250,000/s per client everywhere, including login | Env-configurable per route; defaults: auth 5/s, orders+payments 40/s, inventory 80/s, products 200/s (per client) |

## Correctness fixes
- **Redis stock was never written**: a fresh deploy could not check out. New `LiveStockService` seeds from PostgreSQL at startup (SETNX) and every 60s, and applies retailer stock changes as a delta after DB commit.
- **Abandoned checkouts never released stock**: new `OrderExpiryScheduler` (`findStalePendingOrders` was never called). The Redis hold key now outlives the 5-minute promise by 180s so the release can still find it.
- **Payment success never confirmed an order or consumed stock**: payment-service now publishes `payment-events`; order-service consumes them and confirms (commit sale) or cancels (return stock). Guarded `PENDING`-only transitions make this idempotent and safe against racing the sweeper.
- **Webhook could never match a payment** (`providerReference` was never set): now assigned at initiation.
- Sales are recorded durably (`commitSale`) so a Redis restart cannot re-seed stale stock and oversell.
- Gateway circuit-breaker fallback returned 405 for non-GET; anonymous `GET /api/v1/products` was blocked by the JWT filter.

## Performance
- Order list: N+1 queries -> 2 queries. Checkout no longer holds a DB connection across blocking inventory HTTP calls (only the write is transactional).
- Migration `V4__order_sweeper_indexes.sql` (partial index for the sweeper, user+date index).

## Config you must set
- `PAYMENT_WEBHOOK_SECRET` (payment-service refuses to start without it). docker-compose has a dev-only default; set a real value in k8s (`devops/k8s/base/secrets.yaml`).
- Load tests: run the gateway with `SPRING_PROFILES_ACTIVE=loadtest` or the new limits will throttle a single k6 client.

## Behaviour changes that may surprise you
- `load-test/k6-flash-sale.js` now targets inventory-service directly (`INVENTORY_URL`, default :8082).
- **`testing/jmeter-flash-sale-plan.jmx` still calls `/inventory/hold` via the gateway and will now get 404. Not changed.**
- New event contract `payment-events` / `payment-events.DLQ` (3 partitions each).

## Known gaps (not fixed)
- `GET /api/v1/payments/order/{id}` returns payment entities with no ownership check.
- Inventory hold/release endpoints are still unauthenticated *inside* the cluster; restrict with a NetworkPolicy.
- Order-service Kafka publish after commit is fire-and-forget; a failed publish leaves a PENDING order that the sweeper later expires.

---

# Step 2: catalogue and live-stock API
See `docs/api-contracts.md` ("Storefront catalogue & live stock") for the exact contract.

- **Listing**: `GET /api/v1/products` with search, category/brand/price filters, sort, pagination, in one SQL query (+count). Replaces the Elasticsearch-then-`findById`-per-hit loop (N+1) and its `Or`/`And` precedence bug, which let **inactive products match by name**. `GET /products/facets` feeds the filter sidebar.
- **Brand and list price (MRP)** on products; deactivated products now 404; only the owner or an admin may edit/deactivate a product.
- **Elasticsearch is optional** (`SEARCH_ES_ENABLED=false`): reads come from PostgreSQL, the index is just a secondary copy.
- **Live stock**: `GET /inventory/stock?ids=` (one Redis MGET for up to 100 products) and an SSE `SNAPSHOT` first event. Hold-driven stock events are coalesced to <=1/product/second so a flash sale cannot flood Kafka or SSE clients.
- **`PUT /api/v1/cart`**: atomic, idempotent replace (the old add-per-item flow doubled quantities on retry).
- Migration `V5__catalog_search.sql`: `brand`, `mrp`, partial and trigram indexes (trigram step is skipped, not failed, if the DB user cannot create the extension).
- Seed files set brand/MRP on the demo SKUs.
- Graceful shutdown and health probes enabled on product-service.

## Deploy order matters
product-service validates entities against the schema (`ddl-auto: validate`), and inventory-service owns Flyway. **Deploy inventory-service (runs V5) before the new product-service**, or product-service fails to start on the missing columns.

## Needs `mvn verify` (not checkable offline)
JPA specification/projection queries, the guarded `@Modifying` order update, and the Spring Data default methods compile at the syntax level but have never been run against Hibernate/Postgres.

## Cache note
`ProductResponse` is cached in Redis for 5 minutes. Entries cached before the upgrade lack `brand`/`mrp` until they expire (or flush the `products` cache on deploy).

---

# Production hardening

## What was verified for real (not just "parses")
| Check | Result |
|---|---|
| **Real Redis**: batch stock-hold script, 19 checks incl. a 300-buyer / 50-unit race | 19 pass; exactly 50 winners, stock ends at 0 |
| **Real Postgres 16**: all 8 migrations in order on an empty DB, re-applied, outbox `SKIP LOCKED` with two concurrent sessions, partition maintenance incl. the stuck-rows case | pass; replicas never lock the same row |
| **kubeconform (strict, K8s 1.29 schemas)** on the kustomize-rendered manifests | 45/45 valid (and a bad manifest is rejected) |
| **actionlint** on both workflows | clean (it caught a real YAML error in my first draft) |
| **promtool** on the alert rules | 10 rules valid |
| **Strict YAML** (rejects duplicate keys) over all 29 YAML files | clean (it caught two duplicate-key bugs I had introduced) |
| 52 pure-Java unit tests | pass |

**Not verified:** nothing was compiled by Maven or run on Spring/Hibernate/Kafka. The rewritten `OrderServiceTest`, the new
`PaymentServiceTest` cases and `AuthServiceTest` are untested; JPA queries (`findAllById`, projections, the guarded updates)
have never run on Hibernate; Docker images were not built; the k6 scripts and the deploy job were never run.
Run `mvn verify` first.

## Bugs found while hardening (all fixed)
1. **No payment could ever be created from an order.** `payments` has a foreign key to `orders(id, created_at)`, but the order event carried a *later* timestamp than the order row, so every payment insert violated it. Now `occurredAt` is the order's own `created_at` (truncated to microseconds, as Postgres stores it).
2. **...and order-service's Kafka serializer stamped a Java class-name header** that payment-service rejected as untrusted. Producers no longer add it; consumers ignore it.
3. **Rate-limit key was spoofable and, behind a load balancer, shared.** A client could rotate `X-User-Id` to get unlimited buckets on `/login`; behind ingress every anonymous user shared one bucket. Fixed (identity headers stripped; client IP taken from a configured number of trusted proxy hops).
4. **Order partitions ran out in 2026-10** and the promised maintenance job did not exist (V8 + scheduler).
5. **Duplicate YAML keys** I introduced in inventory-service and api-gateway (fixed; CI guard added).
6. A stale idempotent-replay marker could have reported "held" with nothing reserved (an oversell); the Lua script now verifies the holds still exist.

## Checkout path
- **One call to hold the whole cart** (`hold_stock_batch.lua`, all-or-nothing, replay-safe) instead of one call per line, and **one call for all prices** instead of one per line. Nothing to roll back when stock is short.
- **`Idempotency-Key`** on `POST /orders` (retry-safe, double-click-safe).
- **Transactional outbox**: the order and its event are committed together; a relay publishes to Kafka (at-least-once, `SKIP LOCKED`, ordered, dead-letters unreadable rows). `payment-service` now ignores a duplicate event for an order that already has a payment, and a unique index backs that up (V7).
- **Timeouts and bounded connection pools** on outbound calls (there were none: a stalled inventory-service hung checkout threads forever). Retries use jittered exponential backoff and no longer retry business "out of stock" answers.
- DB pool sized down (30 -> 20) and `connection-timeout` set, now that no connection is held across network calls.

## Infrastructure
- **Redis split by role** (compose + k8s): *core* (`noeviction`, AOF: stock, holds, carts, idempotency) vs *cache* (`allkeys-lru`, no persistence: product cache, rate limiter). A cache fill can no longer evict a stock counter.
- **PgBouncer-safe**: `prepareThreshold=0` on JDBC URLs; Flyway on a direct connection (`SPRING_FLYWAY_URL`).
- **Kubernetes**: images pinned by CI to the commit SHA (kustomize; no `:latest`), non-root numeric UID, read-only root filesystem, dropped capabilities, seccomp, startup probes, `preStop` drain + graceful shutdown on every service, PodDisruptionBudgets, topology spread, HPAs on CPU only (JVM memory is flat and useless for scaling), NetworkPolicies (only order-service and the gateway can reach inventory-service), a separate SSE Ingress (long timeouts, no buffering, per-IP connection cap), a cache-Redis Deployment. Apply with `kubectl apply -k devops/k8s/base`.
- **Dockerfiles**: JVM flags (`MaxRAMPercentage=70`, exit on OOM), healthchecks, `exec` so SIGTERM reaches the JVM, `backend/.dockerignore`.
- **CI/CD**: JDK 21 (was 17 against a Java 21 project), real-Postgres/Redis checks, config validation, Trivy scan, SHA-only image tags, builds for `develop` too, and real deploy jobs (skipped with a message if no `KUBE_CONFIG` secret).
- **Observability**: `devops/monitoring/alerts.yml` (5xx rate, p99 latency, DB pool saturation, heap, 429 spikes, outbox backlog, Kafka lag, open circuit breakers); latency histograms enabled on all services; `order_outbox_pending` gauge.
- **Load tests**: `testing/k6-checkout-flow.js` (the whole loop end to end, incl. idempotent replay and a signed webhook), `testing/k6-sse-connections.js`, and `docker-compose.loadtest.yml`.

## Deploy order (changed)
1. **inventory-service** first (runs migrations V5-V8, adds `/hold-batch`), 2. **product-service** (adds `/prices`), 3. everything else.
Deploying the new order-service first makes checkout fail (it calls the two new endpoints).
Set `PAYMENT_WEBHOOK_SECRET`, and `TRUSTED_PROXY_HOPS` to the real number of proxies in front of the gateway.

## Measured, with caveats
Single Redis core in a 1-vCPU sandbox (benchmark client and server shared that core), stock-hold script, unique keys per request:
**~30,000 holds/s (1 line), ~21,000 holds/s (3 lines)**. This is the Redis step only, not end-to-end checkout throughput.

## Not done (needs infrastructure or a decision)
Admission control / waiting room for flash sales; CDN; Postgres read replica routing; provisioning replicated Redis/Kafka/Postgres (documented in `STATEFUL_INFRA.md`, not created); per-account login throttling (the gateway limits per IP/user only); short-lived tokens + HttpOnly cookie session (frontend work); OpenTelemetry tracing; scanning of the built images (only the repo is scanned); a dedicated SSE tier beyond the ingress limits.
