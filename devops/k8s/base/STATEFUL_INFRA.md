# Stateful infrastructure (Postgres, Redis Cluster, Kafka)

Deliberately **not** included as raw StatefulSet manifests here. Running
Postgres, a real Redis Cluster, and a Kafka cluster reliably in Kubernetes
means correctly handling PodDisruptionBudgets, anti-affinity, PVC storage
classes, backup/restore, and cluster bootstrapping/rebalancing - and the
right answer in almost all real deployments is to use a managed service or
a purpose-built operator rather than hand-rolled YAML:

- **PostgreSQL**: use a managed instance (RDS, Cloud SQL, etc.) or the
  [CloudNativePG](https://cloudnative-pg.io/) operator for in-cluster HA.
- **Redis Cluster**: use a managed instance (ElastiCache, Memorystore) or
  the [Redis Operator](https://github.com/spotahome/redis-operator) for
  in-cluster 6-node (3 master / 3 replica) clusters matching the spec.
- **Kafka**: use a managed service (MSK, Confluent Cloud) or
  [Strimzi](https://strimzi.io/) for in-cluster clusters with proper
  partition/replica management.

For **local development**, docker-compose.yml at the repo root runs
single-node Postgres/Redis/Kafka/Zookeeper containers - see that file and
the root README for the full local dev stack. The application-layer code
(Lua scripts, Kafka topic configs, connection settings) is written to be
cluster-safe when pointed at real clustered infrastructure; see the
comments in `backend/inventory-service` around Redis key design (hash-tag
compatible key patterns) and `backend/*/config/KafkaConfig.java` (topic
partition counts, idempotent producers).

---

## Redis topology (read before choosing "Redis Cluster")

**Run the core Redis as ONE primary with a replica and Sentinel (or a managed equivalent) - not Redis Cluster.**
The stock hold scripts (`hold_stock.lua`, `hold_stock_batch.lua`) touch several keys in a single atomic call
(stock counter + hold key, and for a whole cart one pair per product). Redis Cluster rejects multi-key scripts
whose keys hash to different slots (`CROSSSLOT`), and putting every key under one hash tag would pin the whole
dataset to a single shard anyway. A single primary comfortably serves tens of thousands of holds per second
(measured: ~30k single-line holds/s on one core in a test sandbox - see CHANGES.md), so scale it vertically and
use the replica for failover, not for throughput.

Two separate instances, by role:

| Instance | Holds | Config | Where |
|---|---|---|---|
| **core** (`redis`) | live stock, holds, carts, idempotency keys | `appendonly yes`, `maxmemory-policy noeviction`, replica + Sentinel | provision as managed / StatefulSet |
| **cache** (`redis-cache`) | product cache, gateway rate-limit counters | no persistence, `allkeys-lru` | `redis-cache.yaml` (included) |

`noeviction` on the core instance is deliberate: when memory is full writes fail loudly instead of silently
evicting a stock counter, which would be re-seeded from stale Postgres numbers and could oversell. Alert on
`used_memory / maxmemory` > 80%.

## Postgres connections
Total connections = (replicas of every service) x (that service's `DB_POOL_SIZE`). Keep it under
`max_connections`, or put PgBouncer (transaction mode) in front: then every JDBC URL needs
`?prepareThreshold=0`, and **Flyway must use a direct connection** (`SPRING_FLYWAY_URL`) because DDL and
advisory locks do not work through a transaction-pooling proxy. See `docker-compose.yml` for the pattern.
