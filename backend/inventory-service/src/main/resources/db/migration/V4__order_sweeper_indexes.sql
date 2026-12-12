-- V4__order_sweeper_indexes.sql
-- Access paths for order-service (the orders tables live in this shared schema).
--  * idx_orders_pending_created: the abandoned-order sweeper runs every 30s and only ever looks
--    at PENDING rows older than a cutoff. A partial index keeps it tiny and instant however
--    many historical orders accumulate.
--  * idx_orders_user_created: "my orders" (WHERE user_id = ? ORDER BY created_at DESC).
-- Additive and idempotent: safe to apply while older service versions are still running.
CREATE INDEX IF NOT EXISTS idx_orders_pending_created ON orders (created_at) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_orders_user_created    ON orders (user_id, created_at DESC);
