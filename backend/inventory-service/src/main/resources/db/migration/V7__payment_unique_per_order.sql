-- V7__payment_unique_per_order.sql
-- One payment per order, enforced by the database as a backstop to PaymentService.initiate's check
-- (order events are delivered at-least-once). Created only if no duplicates already exist, so the
-- migration can never fail a deploy on legacy data; in that case it logs a notice and skips.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM payments GROUP BY order_id HAVING count(*) > 1) THEN
        RAISE NOTICE 'uq_payments_order skipped: duplicate payments exist, clean them up first';
    ELSE
        CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_order ON payments (order_id);
    END IF;
END $$;
