-- V8__orders_partition_maintenance.sql
-- orders is RANGE-partitioned by created_at, but V3 only created partitions up to 2026-10 and mentioned a
-- "rolling-partition job" that never existed. After that date every order lands in orders_default, and a
-- month's partition can no longer be created once rows for it sit in the default partition.
-- This function creates the current month plus N months ahead. It is idempotent and safe to run from every
-- replica (advisory lock). If rows for a month are ALREADY in orders_default it does NOT touch them (moving
-- rows would violate the order_items/payments foreign keys): it raises a warning for an operator instead.
CREATE OR REPLACE FUNCTION ensure_orders_partitions(months_ahead INT DEFAULT 3) RETURNS INT AS $$
DECLARE
    lo DATE;
    hi DATE;
    pname TEXT;
    created INT := 0;
    i INT;
BEGIN
    PERFORM pg_advisory_xact_lock(727001);
    FOR i IN 0..months_ahead LOOP
        lo := (date_trunc('month', now()) + make_interval(months => i))::date;
        hi := (lo + INTERVAL '1 month')::date;
        pname := 'orders_' || to_char(lo, 'YYYY_MM');
        IF to_regclass(pname) IS NULL THEN
            IF EXISTS (SELECT 1 FROM orders_default WHERE created_at >= lo AND created_at < hi) THEN
                RAISE WARNING 'cannot create partition %: rows for this month are already in orders_default; move them manually', pname;
            ELSE
                EXECUTE format('CREATE TABLE %I PARTITION OF orders FOR VALUES FROM (%L) TO (%L)', pname, lo, hi);
                created := created + 1;
            END IF;
        END IF;
    END LOOP;
    RETURN created;
END;
$$ LANGUAGE plpgsql;

SELECT ensure_orders_partitions(3);
