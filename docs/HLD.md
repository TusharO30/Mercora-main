# High-Level Design (HLD) Document
# Mercora: High-Concurrency Flash-Sale E-Commerce Platform

---

## Document Control
- **Project Name:** Mercora Flash-Sale E-Commerce Platform
- **Document Version:** 1.0.0
- **Status:** Approved / Architecture Baseline
- **Authors:** Core Platform Architecture Engineering Team
- **Target Audience:** Engineering Leads, System Architects, Backend Developers, DevOps/SREs, Product Managers

---

## 1. Executive Summary & Business Context

### 1.1 Executive Summary
Mercora is an enterprise-grade, distributed microservices e-commerce platform specifically engineered to conquer the extreme concurrency dynamics of modern flash-sale events. During a typical flash sale, thousands to hundreds of thousands of concurrent shoppers attempt to purchase a strictly limited inventory pool (e.g., 100 to 5,000 units) within seconds of sale commencement.

Standard e-commerce platforms collapse under such workloads due to:
1. **Database Contention & Row Lock Saturation:** Synchronous row-level locking (`SELECT ... FOR UPDATE`) in relational databases causes severe connection starvation, deadlocks, and cascading thread exhaustion.
2. **Overselling & Inconsistency:** Distributed race conditions between inventory checking and order deduction result in phantom stock reservations and overselling.
3. **Cart Hoarding:** Users lock inventory indefinitely without completing purchases, depleting available stock for other active buyers.
4. **Cascading Failure:** Outages in auxiliary services (such as payments or recommendations) directly block the checkout pipeline.

Mercora resolves these challenges through an event-driven, polyglot persistence architecture. By moving the hot-path stock reservation into single-threaded atomic Redis Lua scripts, decoupling order intake from payment processing using Apache Kafka with manual offset commits, employing PostgreSQL range partitioning with PgBouncer connection multiplexing, and pushing live inventory adjustments via Server-Sent Events (SSE), Mercora delivers guaranteed zero-oversell, zero distributed deadlocks, and sub-500ms checkout latency under massive burst loads.

---

## 2. Business Objectives & System Requirements

### 2.1 Core Problem Statement
How to facilitate the sale of a finite pool of high-demand items to a massive concurrent user base without:
- Ever overselling beyond available inventory ($0$ oversell guarantee).
- Creating distributed deadlocks across databases, caches, and message brokers.
- Placing slow, blocking disk writes in the synchronous path of checkout clicks.
- Allowing payment processing delays or third-party gateway latency to degrade order intake.

### 2.2 Functional Requirements
1. **User Management & RBAC:** Secure registration, authentication, and role-based access control supporting four discrete personas: `CUSTOMER`, `RETAILER`, `BULK_BUYER`, and `ADMIN`.
2. **Product Catalog & Discovery:** High-speed product retrieval, catalog search with full-text search capability, and category filtering.
3. **High-Performance Flash-Sale Checkout:**
   - Server-side Redis carts.
   - Atomic checkout hold placement with automatic 5-minute time-to-live (TTL).
   - Atomic hold cancellation and automatic TTL expiry reconciliation.
   - Immediate rollback of partial holds when multi-item checkout encounters out-of-stock items.
4. **Bulk Buyer Order Approval Workflow:**
   - Dedicated 2-hour atomic bulk locks (`bulk:lock:*`) that isolate wholesale stock requests from consumer flash-sale traffic.
   - Administrative review queue to either approve (permanently consume lock) or reject (return stock to pool).
5. **Retailer Stock Management:**
   - Inventory adjustments via optimistic concurrency control (OCC).
   - Real-time stock change propagation across Redis caches and active client browsers.
6. **Asynchronous Payment Orchestration:**
   - Reliable ingestion of checkout orders via Kafka.
   - At-least-once processing semantics backed by a Dead Letter Queue (DLQ).
   - Webhook processing for third-party payment provider notifications.
7. **AI-Driven Insights:**
   - User-tailored product recommendation generation.
   - Dynamic surge/decay pricing based on real-time stock velocity and browsing intensity.
   - Multi-factor transactional fraud risk evaluation.
8. **Real-Time Client Updates:**
   - Low-latency Server-Sent Events (SSE) broadcasting live stock changes directly to product pages.

### 2.3 Non-Functional Requirements & Performance SLAs

| Metric / Dimension | Target SLA / SLO | Architecture Mechanism |
|---|---|---|
| **Order Placement Latency** | **P95 < 200ms, P99 < 500ms** | Redis Lua check-and-deduct in-memory; async payment via Kafka |
| **System Throughput** | **10,000 orders/minute sustained** | Distributed microservices, Netty Gateway rate limiter, PgBouncer |
| **Peak Concurrency Target** | **250,000 concurrent requests** | Virtual Threads (Java 21/25), reactive Gateway, connection pooling |
| **Inventory Integrity** | **0% Oversell (Absolute Invariance)** | Single-threaded atomic Redis Lua execution (`EVALSHA`) |
| **Availability** | **99.95% uptime** | Redundant stateless pods, Circuit Breakers, Kafka DLQ recovery |
| **Live Stock Notification** | **< 200ms latency to client** | Kafka event relay -> SSE broadcaster stream |
| **Fault Isolation** | **Total isolation of downstream failures** | Resilience4j circuit breakers + fallbacks on synchronous RPCs |

---

## 3. High-Level System Architecture & Topology

Mercora follows a microservices architecture pattern, separating write-heavy flash-sale transactional paths from read-heavy catalog queries and asynchronous workflows.

```
                                  ┌───────────────────────────────┐
                                  │      Client Applications      │
                                  │  Next.js 14 Web / Mobile PWA  │
                                  └───────────────┬───────────────┘
                                                  │
                                                  │ HTTPS / WSS / SSE
                                                  ▼
                                  ┌───────────────────────────────┐
                                  │   Spring Cloud API Gateway    │  Port 8080
                                  │ (Netty / WebFlux / Rate Limit)│
                                  └───────┬───────────────┬───────┘
                                          │               │
                 ┌────────────────────────┴────────┐      │  SSE Stream
                 │ JWT Claims Injected             │      │  (Direct Relay)
                 ▼                                 ▼      ▼
    ┌─────────────────────────┐      ┌─────────────────────────┐
    │      User Service       │      │    Inventory Service    │  Port 8082
    │  (Auth, BCrypt, RBAC)   │      │ (Lua Stock Holds & SSE) │
    │        Port 8081        │      └──────┬───────────┬──────┘
    └────────────┬────────────┘             │           │
                 │                          │           │
    ┌────────────┴────────────┐             │           │
    │     Product Service     │             │           │
    │ (Catalog & Search Sync) │             │           │
    │        Port 8083        │             │           │
    └────────────┬────────────┘             │           │
                 │                          │           │
    ┌────────────┴────────────┐             │           │
    │      Order Service      │◄────────────┘           │
    │ (Cart & Checkout Orchestrator)                    │
    │        Port 8084        │                         │
    └────────────┬────────────┘                         │
                 │                                      │
                 │ Kafka: order-events                  │ Kafka: inventory-events
                 ▼                                      ▼
    ┌─────────────────────────┐            ┌─────────────────────────┐
    │     Payment Service     │            │       AI Service        │  Port 8000
    │ (Manual Offset Commit)  │            │ (Pricing, Recs, Fraud)  │
    │        Port 8085        │            │      FastAPI / Python   │
    └────────────┬────────────┘            └─────────────────────────┘
                 │
                 ▼
 ═════════════════════════════════════════════════════════════════════════════════
                              PERSISTENCE & MIDDLEWARE
 ═════════════════════════════════════════════════════════════════════════════════
  ┌───────────────────┐  ┌───────────────────┐  ┌──────────────────────────────┐
  │   Redis Cluster   │  │   Apache Kafka    │  │        Elasticsearch         │
  │ Stock counters,   │  │ 3-broker cluster, │  │ Full-text catalog search,    │
  │ Carts, Hold TTLs  │  │ order-events, DLQ │  │ category filter index        │
  └───────────────────┘  └───────────────────┘  └──────────────────────────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │    PgBouncer    │  Connection Multiplexing
                         │ (Transac. Mode) │  (1000 client -> 80 backend)
                         └────────┬────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │   PostgreSQL    │  Range-Partitioned Orders,
                         │   Primary DB    │  Optimistic Locking (@Version)
                         └─────────────────┘
```

---

## 4. Microservice Breakdown & Responsibilities

### 4.1 API Gateway (`api-gateway` · Port 8080)
- **Framework:** Spring Cloud Gateway (Non-blocking Reactive Netty core).
- **Core Functions:**
  - **Reverse Proxy & Routing:** Dispatches incoming URI paths (`/api/v1/*`) to upstream microservices using container-native DNS.
  - **Global Edge Authentication (`JwtAuthGlobalFilter`):** Intercepts requests, validates HMAC-SHA256 JWT tokens from the `Authorization` header, rejects invalid requests with HTTP 401 Unauthorized, and injects authenticated identity headers (`X-User-Id`, `X-User-Email`, `X-User-Roles`) into downstream requests.
  - **Allowlist Routing:** Public endpoints (e.g., `/api/v1/auth/login`, `/api/v1/auth/register`, `/api/v1/products/**` [GET], `/api/v1/inventory/stream/**`) bypass token enforcement.
  - **Distributed Rate Limiting (`RequestRateLimiter`):** Enforces a Redis-backed token bucket algorithm (default capacity 250,000 tokens, replenish rate 250,000 tokens/sec) per user/IP to defend against DoS and abusive checkout bot traffic.
  - **Circuit Breaker Integration:** Wraps unstable downstream routes with Resilience4j circuit breakers and forward rules (e.g., `/fallback/inventory`).

### 4.2 User Service (`user-service` · Port 8081)
- **Framework:** Spring Boot 3, Spring Security, Spring Data JPA.
- **Data Store:** PostgreSQL `users` table.
- **Core Functions:**
  - Secure credential registration and authentication using BCrypt (work factor 12).
  - Issues signed JWT tokens carrying user identity, email, and assigned role (`CUSTOMER`, `RETAILER`, `BULK_BUYER`, `ADMIN`).
  - Account state inspection via `GET /api/v1/auth/me`.

### 4.3 Product Service (`product-service` · Port 8083)
- **Framework:** Spring Boot 3, Spring Data JPA, Spring Data Elasticsearch, Spring Data Redis.
- **Data Stores:** PostgreSQL `products` table, Redis 7 (Cache), Elasticsearch 8.x.
- **Core Functions:**
  - Product catalog CRUD operations restricted to `ADMIN` and `RETAILER` roles.
  - Read-Through Caching: Product details (`GET /api/v1/products/{id}`) cached in Redis with a 5-minute TTL.
  - Dual-Write Search Synchronization: Automatically updates Elasticsearch document index (`ProductDocument`) upon catalog insertions, updates, or soft deletions.
  - Full-text fuzzy search and category filtering via Elasticsearch (`GET /api/v1/products/search`).

### 4.4 Inventory Service (`inventory-service` · Port 8082)
The critical concurrency anchor of the platform.
- **Framework:** Spring Boot 3, Spring Data JPA, Spring Data Redis, Spring Kafka.
- **Data Stores:** Redis 7 (primary atomic operational counter), PostgreSQL `inventory` table (durable record of truth).
- **Core Functions:**
  - **Atomic Stock Holds (`hold_stock.lua`):** Evaluates stock sufficiency and reserves items within a single Redis thread execution cycle, issuing a 5-minute checkout hold key.
  - **Atomic Stock Releases (`release_hold.lua`):** Reverts held items back to active stock (`RETURN` mode) or consumes them permanently upon order confirmation (`CONSUME` mode).
  - **Bulk Stock Locking (`bulk_lock.lua`):** Places long-lived (2-hour) wholesale stock locks to prevent retail checkout from starving institutional buyers.
  - **Optimistic Stock Corrections:** Admin/Retailer catalog stock changes execute against PostgreSQL using JPA `@Version` optimistic locking (zero row locks), propagating updates via Kafka to Redis.
  - **Background Hold Reaper (`ReleaseExpiredHoldsScheduler`):** Periodic 60-second cron job reconciling orphaned/expired Redis holds and synchronizing state with PostgreSQL.
  - **Real-Time Stock SSE Relay (`InventoryEventSseRelay` & `InventoryEventBroadcaster`):** Listens to Kafka `inventory-events` and pushes live stock updates to connected frontend clients over Server-Sent Events (`GET /api/v1/inventory/stream/{productId}`).

### 4.5 Order Service (`order-service` · Port 8084)
- **Framework:** Spring Boot 3, Spring Data JPA, Spring Data Redis, Spring Kafka, Spring WebClient.
- **Data Stores:** Redis 7 (cart state), PostgreSQL `orders`, `order_items`, and `bulk_orders` tables.
- **Core Functions:**
  - **Server-Side Shopping Cart:** Stores user carts in Redis Hashes (`cart:{userId}`), isolating cart mutations from relational database load.
  - **Checkout Orchestration:** Coordinates multi-item orders:
    1. Validates product availability and retrieves unit prices from `product-service`.
    2. Atomically requests stock holds from `inventory-service`.
    3. Handles partial failures: if item $N$ fails hold acquisition, dispatches compensating release calls (`returnStock=true`) for items $1 \dots N-1$.
    4. Persists the order in `PENDING` status to PostgreSQL.
    5. Clears the user's cart in Redis.
    6. Publishes an `OrderPlacedEvent` to Kafka topic `order-events` (partitioned by `orderId`).
  - **Bulk Order Lifecycle Management:**
    - Records wholesale purchase applications (`PENDING_APPROVAL`) linked to Redis bulk locks.
    - Exposes administrative approval/rejection endpoints (`POST /api/v1/bulk-orders/{id}/approve` and `/reject`).

### 4.6 Payment Service (`payment-service` · Port 8085)
- **Framework:** Spring Boot 3, Spring Data JPA, Spring Kafka.
- **Data Store:** PostgreSQL `payments` table.
- **Core Functions:**
  - **Event-Driven Intake:** Consumes `OrderPlacedEvent` from Kafka topic `order-events` under consumer group `payment-service-group`.
  - **Manual Offset Commit (`AckMode.MANUAL_IMMEDIATE`):** Commits the Kafka consumer offset *only after* the payment entity is durably persisted to PostgreSQL. If the service crashes mid-processing, Kafka automatically redelivers the event to another consumer instance.
  - **Dead Letter Queue (DLQ):** Failed events after 3 exponential retries are rerouted to `order-events.DLQ` via Spring's `DeadLetterPublishingRecoverer` for manual inspection and audit.
  - **Asynchronous Provider Webhooks:** Receives payment gateway status callbacks (`POST /api/v1/payments/webhook`) and transitions payment records using `@Version` optimistic locking.

### 4.7 AI Service (`ai-service` · Port 8000)
- **Framework:** Python 3.11+, FastAPI, Pydantic, Uvicorn.
- **Core Functions:**
  - **Personalized Recommendations (`POST /recommendations`):** Evaluates user viewing histories, purchase patterns, and catalog categories to generate ranked recommendation lists.
  - **Real-Time Dynamic Pricing (`POST /dynamic-price`):** Implements dynamic pricing algorithms factoring in base price, current stock velocity, view spikes, and purchase volume over the preceding hour.
  - **Fraud Detection Engine (`POST /fraud-check`):** Multi-factor scoring analyzing order velocity in the last 24h, billing/shipping geographic discrepancies, account age, and order value thresholds to return a risk score ($0.0 - 1.0$) and action recommendation (`APPROVE`, `REVIEW`, `DECLINE`).

### 4.8 Frontend Web Application (`frontend` · Port 3000)
- **Framework:** Next.js 14 (App Router), React 18/19, TypeScript, Tailwind CSS, Zustand.
- **Core Functions:**
  - **Role-Based Portals:** Specialized dashboards for `CUSTOMER` (order history, cart), `RETAILER` (inventory management, stock overrides), `BULK_BUYER` (wholesale requests, approval status), and `ADMIN` (system monitoring, bulk order approvals).
  - **Live Inventory Indicator:** Consumes Server-Sent Events from `inventory-service` to visually display live stock fluctuations and "Out of Stock" alerts without page reloads.
  - **Hold Expiration Countdown:** Interactive checkout timer (`CheckoutTimer.tsx`) synchronizing with the server-side 5-minute Redis hold window.

---

## 5. Deep-Dive: Core Workflows & Data Flows

### 5.1 Flash-Sale Checkout & Stock Reservation Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Customer Client
    participant GW as API Gateway
    participant OS as Order Service
    participant IS as Inventory Service
    participant R as Redis (Inventory)
    participant DB as PostgreSQL
    participant K as Kafka (order-events)

    User->>GW: POST /api/v1/orders (Bearer JWT)
    GW->>GW: Verify JWT & Apply Rate Limit (250k req/s)
    GW->>OS: Forward Request with X-User-Id
    OS->>OS: Read Cart from Redis (cart:{userId})
    
    loop For each item in Cart
        OS->>IS: POST /api/v1/inventory/hold {productId, userId, quantity}
        IS->>R: EVALSHA hold_stock.lua [stockKey, holdKey] [qty, ttl=300]
        alt Stock Available
            R-->>IS: {1, remainingStock}
            IS-->>OS: 200 OK (Hold Acquired)
        else Insufficient Stock
            R-->>IS: {0, currentStock}
            IS-->>OS: 409 Conflict (Out of Stock)
            OS->>IS: Compensating POST /release (Rollback previous items)
            IS->>R: EVALSHA release_hold.lua (mode=RETURN)
            OS-->>GW: 409 Insufficient Stock
            GW-->>User: 409 Conflict (Stock Exhausted)
        end
    end

    OS->>DB: INSERT orders (status=PENDING), INSERT order_items
    OS->>R: DEL cart:{userId}
    OS->>K: Publish OrderPlacedEvent (Key: orderId)
    OS-->>GW: 201 Created (orderId, holdExpiresAt)
    GW-->>User: 201 Order Placed (5-min Timer Initiated)
```

### 5.2 Asynchronous Payment Ingestion & Manual Offset Commit

```mermaid
sequenceDiagram
    autonumber
    participant K as Kafka (order-events)
    participant PS as Payment Service
    participant DB as PostgreSQL (payments)
    participant DLQ as Kafka (order-events.DLQ)
    actor PG as External Payment Provider

    K->>PS: Poll OrderPlacedEvent (orderId, amount, userId)
    PS->>PS: Check Idempotency Key
    alt Processing Successful
        PS->>DB: INSERT INTO payments (status=INITIATED, version=0)
        DB-->>PS: Transaction Committed
        PS->>K: Manual Acknowledgment (ack.acknowledge())
    else Transient DB / Network Error
        PS-->>PS: Retry with Exponential Backoff (3 attempts)
        alt Retry Exhausted
            PS->>DLQ: Publish to order-events.DLQ (with error headers)
            PS->>K: Acknowledge Original Message (prevent consumer stall)
        end
    end

    Note over PS,PG: Out-of-band Payment Execution
    PG->>PS: POST /api/v1/payments/webhook {providerReference, status=SUCCEEDED}
    PS->>DB: UPDATE payments SET status=SUCCEEDED WHERE version=@version
```

### 5.3 Live Stock Broadcast (Kafka to SSE)

```mermaid
sequenceDiagram
    autonumber
    participant Admin as Retailer / Admin
    participant IS as Inventory Service
    participant DB as PostgreSQL (inventory)
    participant R as Redis (stockKey)
    participant K as Kafka (inventory-events)
    participant SSE as InventoryEventBroadcaster
    actor Client as Product Page Shoppers

    Client->>IS: GET /api/v1/inventory/stream/{productId}
    IS->>SSE: Register SseEmitter in ConcurrentHashMap
    
    Admin->>IS: PUT /api/v1/inventory/{id}/stock?quantity=500
    IS->>DB: UPDATE inventory SET available_stock=500, version=version+1
    DB-->>IS: Commit OK
    IS->>R: SET stock:product:{productId} 500
    IS->>K: Publish InventoryUpdateEvent {productId, availableStock=500}
    
    K->>IS: InventoryEventSseRelay consumes event
    IS->>SSE: broadcast(productId, stock=500)
    SSE-->>Client: SSE Event data: {"productId":"...", "availableStock":500}
```

---

## 6. Detailed Data Architecture & Storage Strategy

### 6.1 Polyglot Storage Topology
Mercora eliminates I/O bottlenecks by categorizing data according to access velocity, durability, and search requirements:

| Data Store | Role / Purpose | Access Pattern | Retention / Volatility |
|---|---|---|---|
| **Redis 7 Cluster** | Stock counters, checkout holds, bulk locks, server-side carts | In-memory key-value, atomic Lua script execution | Volatile with AOF persistence (`appendfsync everysec`) |
| **PostgreSQL 15** | System of record for users, products, inventory, orders, payments | ACID transactions, range-partitioned tables | Durable, ACID, WAL enabled |
| **Apache Kafka** | Asynchronous event streaming, service decoupling | Sequential append-only partitioned log | 7-day retention, multi-broker replication |
| **Elasticsearch 8** | Product catalog search, category aggregation | Distributed inverted index, fuzzy full-text search | Replicable from PostgreSQL `products` |

### 6.2 Relational Database Schema & Range Partitioning
The database schema (`db/migration/V1__schema.sql`) implements strict relational constraints combined with table partitioning for horizontal scale.

#### Entity Relationship Model (ERD)

```mermaid
erDiagram
    USERS ||--o{ PRODUCTS : owns
    USERS ||--o{ ORDERS : places
    USERS ||--o{ BULK_ORDERS : requests
    PRODUCTS ||--|| INVENTORY : tracks
    PRODUCTS ||--o{ ORDER_ITEMS : contains
    PRODUCTS ||--o{ BULK_ORDERS : targets
    ORDERS ||--|{ ORDER_ITEMS : includes
    ORDERS ||--|| PAYMENTS : settles

    USERS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    PRODUCTS {
        uuid id PK
        varchar sku UK
        varchar name
        text description
        varchar category
        numeric price
        uuid retailer_id FK
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    INVENTORY {
        uuid id PK
        uuid product_id FK,UK
        int available_stock
        int reserved_stock
        bigint version
        timestamptz updated_at
    }

    ORDERS {
        uuid id PK
        timestamptz created_at PK
        uuid user_id FK
        varchar status
        numeric total_amount
        timestamptz updated_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        timestamptz order_created_at FK
        uuid product_id FK
        int quantity
        numeric unit_price
    }

    BULK_ORDERS {
        uuid id PK
        uuid user_id FK
        uuid product_id FK
        int quantity
        varchar status
        timestamptz requested_at
        timestamptz decided_at
        uuid decided_by FK
    }

    PAYMENTS {
        uuid id PK
        uuid order_id FK
        timestamptz order_created_at FK
        varchar provider_reference UK
        varchar status
        numeric amount
        bigint version
        timestamptz created_at
    }
```

#### Range Partitioning Strategy on `orders`
The `orders` table is partitioned by `RANGE (created_at)`:
```sql
CREATE TABLE orders (
    id UUID NOT NULL DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    status VARCHAR(32) NOT NULL CHECK (status IN ('PENDING','CONFIRMED','CANCELLED','EXPIRED','FULFILLED')),
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);
```
- **Partition Granularity:** Monthly rolling partitions (e.g., `orders_2026_08`, `orders_2026_09`, `orders_2026_10`) with an `orders_default` catch-all partition.
- **Partition Pruning:** Foreign keys from `order_items` and `payments` include `order_created_at` in compound references (`FOREIGN KEY (order_id, order_created_at) REFERENCES orders(id, created_at)`), ensuring PostgreSQL executes partition pruning at query planning time without scanning irrelevant historical tables.

### 6.3 Connection Multiplexing with PgBouncer
To prevent thread starvation and PostgreSQL connection exhaustion when five microservices scale up under burst traffic:
- **Architecture:** All microservices connect to **PgBouncer** rather than PostgreSQL directly.
- **Pool Mode:** `transaction` mode. Connections are returned to the pool immediately upon completion of a transaction block rather than held for the entire client session.
- **Pool Sizing:**
  - `MAX_CLIENT_CONN = 1000` (service frontend connections).
  - `DEFAULT_POOL_SIZE = 80` (active backend connections to PostgreSQL).
- **Safety Guarantee:** Because Mercora avoids PostgreSQL session-level features (e.g., `LISTEN/NOTIFY`, named prepared statements across transactions, or session advisory locks) and relies on JPA `@Version` optimistic locking, transaction-level pooling operates seamlessly.

### 6.4 In-Memory Key Design & Lua Script Taxonomy

#### Redis Key Schema

| Key Pattern | Data Structure | TTL | Purpose |
|---|---|---|---|
| `stock:product:{productId}` | String (Integer) | None | Live available stock pool |
| `hold:user:{userId}:product:{productId}` | String (Integer) | 300s (5m) | Active checkout hold for a single user |
| `bulk:lock:{productId}:{userId}` | String (Integer) | 7200s (2h) | Institutional wholesale inventory lock |
| `cart:{userId}` | Hash (`productId` -> `qty`) | None | Persistent shopping cart storage |
| `product:cache:{productId}` | String (JSON) | 300s (5m) | Cached product catalog payload |

#### Cluster Hash Tags (`{productId}`)
To ensure atomic Lua execution across multi-node Redis Clusters without triggering `CROSSSLOT Keys in request don't hash to the same slot` errors, key patterns in clustered production environments use hash tags:
- Stock Key: `{product:productId}:stock`
- Hold Key: `{product:productId}:hold:userId`
- Bulk Lock: `{product:productId}:bulk:userId`
Both keys hash based solely on the content inside `{...}`, guaranteeing colocation on the exact same Redis hash slot.

---

## 7. Concurrency Control & Deadlock Prevention Strategy

### 7.1 Single-Threaded Atomic Lua Execution
Traditional approaches use distributed locks (such as Redlock or ZooKeeper recipes). Distributed locks introduce:
- Round-trip network overhead for lock acquisition, lease renewal, and release.
- Edge-case deadlocks if a client node crashes or suffers GC pauses while holding a lock.
- Cascading wait queues under high contention.

**Mercora Decision (ADR-001):** Stock check-and-deduct logic is compiled into Lua scripts executed via `EVALSHA`. Redis executes Lua scripts sequentially and atomically on a single thread. No client can inspect or mutate an intermediate state between stock verification and decrement.

```lua
-- hold_stock.lua execution logic
if redis.call('EXISTS', holdKey) == 1 then
    return {-1, 0} -- Idempotency protection: Hold already active
end

local currentStock = tonumber(redis.call('GET', stockKey) or '0')
if currentStock < qty then
    return {0, currentStock} -- Stock exhausted: 409 Conflict
end

local newStock = redis.call('DECRBY', stockKey, qty)
redis.call('SET', holdKey, qty, 'EX', ttl)
return {1, newStock} -- Hold successfully reserved
```

### 7.2 Strict Layered Subsystem Isolation
Distributed deadlocks typically occur when Transaction $A$ locks Resource 1 and waits for Resource 2, while Transaction $B$ locks Resource 2 and waits for Resource 1.

Mercora enforces an absolute architectural invariant:
$$\text{Redis Lua} \longrightarrow \text{PostgreSQL} \longrightarrow \text{Kafka}$$
1. **Never Interleave:** A thread never holds a PostgreSQL lock or transaction open while awaiting a network response from Redis Lua or Kafka.
2. **Never Upstream Lock:** Downstream event consumers (e.g., Payment Service) never synchronously lock upstream inventory rows.
3. **Optimistic Over Pessimistic (ADR-002):** Retailer catalog and inventory changes use JPA `@Version` optimistic locking. If two updates collide, Hibernate raises an `OptimisticLockException` which is caught and retried (`@Retryable(maxAttempts = 3)`). No database thread ever sleeps waiting for a row lock.

---

## 8. Security Architecture & Threat Modeling

### 8.1 Authentication & JWT Edge Propagation

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant GW as API Gateway (JwtAuthGlobalFilter)
    participant US as User Service
    participant Internal as Downstream Microservice (Order/Inventory)

    Note over Client,US: Authentication Flow
    Client->>GW: POST /api/v1/auth/login {email, password}
    GW->>US: Forward to User Service
    US->>US: BCrypt check & Generate JWT (HMAC-SHA256)
    US-->>Client: {accessToken: "ey...", role: "CUSTOMER"}

    Note over Client,Internal: Authorized Request Flow
    Client->>GW: POST /api/v1/orders (Header: Bearer ey...)
    GW->>GW: Validate Signature & Expiration against JWT_SECRET
    GW->>GW: Extract Claims: id, email, role
    GW->>Internal: Forward Request with headers:<br/>X-User-Id: <uuid><br/>X-User-Email: user@example.com<br/>X-User-Roles: ROLE_CUSTOMER
    Internal->>Internal: JwtAuthFilter constructs SecurityContext
```

### 8.2 Role-Based Access Control (RBAC) Matrix

| Endpoint / Resource | HTTP Method | Permitted Roles | Notes |
|---|---|---|---|
| `/api/v1/auth/**` | POST | Anonymous | Registration & Login |
| `/api/v1/products/**` | GET | Anonymous | Public catalog browsing |
| `/api/v1/products/**` | POST, PUT, DELETE | `ADMIN`, `RETAILER` | Catalog authoring |
| `/api/v1/inventory/{id}/stock` | PUT | `ADMIN`, `RETAILER` | Direct stock replenishment/override |
| `/api/v1/cart/**` | ALL | `CUSTOMER`, `BULK_BUYER`, `ADMIN` | Cart operations |
| `/api/v1/orders/**` | ALL | `CUSTOMER`, `BULK_BUYER`, `ADMIN` | Order submission & history |
| `/api/v1/bulk-orders` | POST | `BULK_BUYER`, `ADMIN` | Wholesale lock reservations |
| `/api/v1/bulk-orders/{id}/approve` | POST | `ADMIN` | Approval of bulk reservation |
| `/api/v1/bulk-orders/{id}/reject` | POST | `ADMIN` | Rejection & stock return |
| `/api/v1/inventory/hold` | POST | Anonymous (Allowlisted) | Restricted to internal server-to-server calls |
| `/api/v1/payments/webhook` | POST | Anonymous (Allowlisted) | External payment gateway signature verified |

---

## 9. Resilience, Fault Tolerance & Error Handling

### 9.1 Circuit Breaker Architecture
Synchronous inter-service RPC calls (e.g., `Order Service` calling `Inventory Service`) are shielded by Resilience4j circuit breakers:
- **Failure Rate Threshold:** 50%
- **Sliding Window Size:** 20 requests
- **Wait Duration in Open State:** 5,000ms
- **Fallback Action:** Immediately returns HTTP 503 / custom fallback response (`InsufficientStockException`), preventing thread pool saturation during downstream inventory service degradation.

### 9.2 Asynchronous Event Retries & Dead Letter Queue (DLQ)
Payment Service implements an explicit recovery pipeline:
1. Event deserialization and initial processing.
2. On transient failure: 3 retries with fixed backoff (1,000ms interval).
3. If retries fail: Reroutes event to `order-events.DLQ` via `DeadLetterPublishingRecoverer` carrying original headers, failure timestamps, and stack traces.
4. Alerts trigger SRE investigation while maintaining consumer group throughput on the primary partition.

---

## 10. Observability & Telemetry Architecture

Mercora incorporates deep observability across all system layers:

```
    ┌──────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
    │  Spring Boot / Micr. │   │    FastAPI (AI)      │   │    Infrastructure    │
    │  /actuator/prometheus│   │   /metrics endpoint  │   │ Postgres/Redis/Kafka │
    └──────────┬───────────┘   └──────────┬───────────┘   └──────────┬───────────┘
               │                          │                          │
               └──────────────────────────┼──────────────────────────┘
                                          ▼
                             ┌────────────────────────┐
                             │   Prometheus Scraper   │ (Port 9090)
                             └──────────┬─────────────┘
                                        │
                                        ▼
                             ┌────────────────────────┐
                             │   Grafana Dashboards   │ (Port 3001)
                             │ Throughput, P99 Latency│
                             │ Connection Pools, CBs  │
                             └────────────────────────┘
```

- **Distributed Tracing:** Micrometer Tracing with Zipkin (`openzipkin/zipkin:2.24` on port 9411) propagates B3 trace headers (`X-B3-TraceId`, `X-B3-SpanId`) across Gateway, Order Service, Inventory Service, and Payment Service.
- **Health Probes:** Spring Boot Actuator exposes `/actuator/health/liveness` and `/actuator/health/readiness` endpoints configured in Kubernetes deployment manifests.
- **Key Operational Metrics Tracked:**
  - `http.server.requests` (P95/P99 latency, status codes).
  - `hikaricp.connections.active` / `hikaricp.connections.pending` (PgBouncer connection health).
  - `resilience4j.circuitbreaker.state` (Circuit breaker status).
  - `kafka.consumer.fetch.manager.records.lag` (Payment ingestion backlog).

---

## 11. Infrastructure, Deployment & Scalability Roadmap

### 11.1 Container Orchestration Topology
Mercora is deployed via Kubernetes manifests (`devops/k8s/base/`):
- **Stateless Microservices:** Deployed as Kubernetes `Deployments` paired with `HorizontalPodAutoscaler` (HPA) configured to autoscale on CPU $> 70\%$ and memory $> 75\%$.
- **Ingress Controller:** Ingress routes external traffic to `api-gateway` and `frontend`.
- **Stateful Infrastructure:** Managed cloud instances or Kubernetes operators (CloudNativePG for PostgreSQL, Redis Operator for 6-node Redis Cluster, Strimzi for Kafka Cluster) handle stateful persistence, backups, and failovers.

### 11.2 High-Concurrency Scalability Roadmap (The 250k Concurrency Plan)

```mermaid
flowchart TD
    P1[Phase 1: Upgrade to Java 21 / 25] -->|Enable Virtual Threads| VT[Non-blocking Carrier Threads on JDBC/RPC]
    P2[Phase 2: PgBouncer Multiplexing] -->|Transaction Mode| PG[Shield PostgreSQL Connection Pool]
    P3[Phase 3: WebFlux SSE Relay] -->|Netty Event Loop| SSE[Multiplex 50k+ SSE Connections]
    P4[Phase 4: Kafka KRaft 3-Broker Cluster] -->|Replication Factor 3| KF[Zero Event Loss Durability]
    P5[Phase 5: Redis Cluster + Hash Tags] -->|Key Colocation| RC[Horizontal Sharded Redis Throughput]

    VT --> TARGET[250,000 Concurrent Flash-Sale Requests Achieved]
    PG --> TARGET
    SSE --> TARGET
    KF --> TARGET
    RC --> TARGET
```

1. **Virtual Threads (Project Loom - Java 21/25):** Switching Tomcat from native platform OS threads to lightweight Virtual Threads (`spring.threads.virtual.enabled=true`) allows millions of concurrent blocking calls (`WebClient.block()`, JDBC queries) without operating system thread starvation.
2. **Reactive SSE Refactoring:** Transitioning `inventory-service`'s SSE relay from Spring MVC `SseEmitter` to Netty-based Spring WebFlux (`Flux<ServerSentEvent>`) allows a single I/O thread to maintain tens of thousands of active client stock indicators.
3. **Redis Cluster Slot Tagging:** Adopting `{productId}` hash tags ensures script atomicity while sharding stock counters horizontally across multi-node clusters.

---

## 12. Verification & Testing Strategy

### 12.1 Testing Pyramid
1. **Unit & Slice Tests:** Mockito and Spring Slice tests for controllers, DTO validation, and service business rules.
2. **In-Process Integration Race Tests (`InventoryLuaScriptRaceConditionTest`):** Uses Testcontainers to spin up an ephemeral Redis container, firing 300 concurrent threads against 100 stock units to mathematically prove zero oversell.
3. **Automated Load Testing Suite:**
   - **k6 Smoke Test (`testing/k6-smoke-test.js`):** 10 VUs validating the register -> cart -> checkout path.
   - **k6 Race Condition Test (`testing/k6-race-condition-test.js`):** 300 concurrent virtual users hitting `/inventory/hold` against 5 stock units, asserting exactly 5 successes, 295 HTTP 409 Conflicts, and 0 HTTP 5xx errors.
   - **JMeter Flash-Sale Plan (`testing/jmeter-flash-sale-plan.jmx`):** 10,000 concurrent threads ramped over 60 seconds against a pool of 100 items, enforcing P99 latency $< 500$ms and throughput $\ge 10,000$ requests/minute.

---

## 13. Summary Matrix of Architectural Decisions (ADRs)

| ADR ID | Decision Summary | Alternatives Considered | Rationale / Trade-Off |
|---|---|---|---|
| **ADR-001** | **Redis Lua scripts for stock holds** | Distributed Locks (Redlock, Zookeeper), DB Row Locks (`SELECT FOR UPDATE`) | Lua runs single-threaded and atomically in Redis, eliminating lock wait times, lock leakage risks, and database connection deadlocks. |
| **ADR-002** | **Optimistic Locking (`@Version`) for Retailer Updates** | Pessimistic Locking (`SELECT FOR UPDATE`), Distributed Mutex | Retailer catalog updates have low collision frequency. Optimistic locking ensures slow database writers never stall checkout traffic. |
| **ADR-003** | **Manual Kafka Offset Commit (`MANUAL_IMMEDIATE`)** | Auto-commit (`enable-auto-commit: true`) | Auto-commit risks silent order drops if the pod crashes after offset commit but before database write. Manual commit enforces durable persistence before acknowledgment. |
| **ADR-004** | **Static DNS / Kubernetes Routing over Eureka** | Netflix Eureka Server + Client Discovery | Docker Compose and Kubernetes provide robust native DNS resolution. Eliminating Eureka reduces cluster complexity without losing elasticity. |

---

## 14. Document Download & Local Access

This High-Level Design document is persisted directly within the workspace repository. It can be accessed, edited, or downloaded at the following paths:

- **Primary Docs Path:** [`docs/HLD.md`](file:///home/miku/web/mercora/docs/HLD.md)
- **Root Repository Path:** [`HLD.md`](file:///home/miku/web/mercora/HLD.md)

### Export & Download Options:
1. **Direct Workspace File:** Open or download [HLD.md](file:///home/miku/web/mercora/HLD.md) directly via your IDE / file browser.
2. **Command-Line Retrieval:**
   ```bash
   # View the document
   cat /home/miku/web/mercora/HLD.md
   
   # Or copy/archive to your target download folder
   cp /home/miku/web/mercora/HLD.md ~/Downloads/Mercora_HLD.md
   ```
3. **HTML / PDF Generation (Optional):**
   ```bash
   # Using pandoc (if installed) to generate PDF or HTML
   pandoc /home/miku/web/mercora/HLD.md -o ~/Downloads/Mercora_HLD.pdf
   pandoc /home/miku/web/mercora/HLD.md -s -o ~/Downloads/Mercora_HLD.html
   ```
