-- V6__outbox_events.sql
-- Transactional outbox for order-service. The order row and the "order placed" event are written in
-- ONE database transaction; a relay publishes the event to Kafka afterwards. Previously the event was
-- sent after commit with no retry, so a failed send left an order with no payment ever created.
CREATE TABLE IF NOT EXISTS outbox_events (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    topic      VARCHAR(100) NOT NULL,
    msg_key    VARCHAR(100) NOT NULL,
    payload    TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at    TIMESTAMPTZ,
    attempts   INT NOT NULL DEFAULT 0
);
-- The relay only ever reads unsent rows: a partial index keeps it tiny however many rows are retained.
CREATE INDEX IF NOT EXISTS idx_outbox_unsent ON outbox_events (created_at) WHERE sent_at IS NULL;
