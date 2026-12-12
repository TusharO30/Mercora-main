#!/usr/bin/env bash
# Applies every Flyway migration, in order, to an EMPTY Postgres, then applies the idempotent ones again
# (a deploy can be retried) and checks the outbox query's locking behaviour.
#   PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE as for psql.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
M="$ROOT/backend/inventory-service/src/main/resources/db/migration"
P="psql -v ON_ERROR_STOP=1 -q -t -A"
for f in $(ls "$M" | sort -V); do echo "apply $f"; $P -f "$M/$f" >/dev/null 2>&1 || { echo "FAILED: $f"; $P -f "$M/$f"; exit 1; }; done
for f in V4__order_sweeper_indexes.sql V5__catalog_search.sql V6__outbox_events.sql V7__payment_unique_per_order.sql V8__orders_partition_maintenance.sql; do
  echo "re-apply $f (must be idempotent)"; $P -f "$M/$f" >/dev/null 2>&1 || { echo "NOT IDEMPOTENT: $f"; exit 1; }; done
# outbox: two concurrent relays must never lock the same row, and a dead-lettered row is skipped
$P -c "insert into outbox_events(topic,msg_key,payload,created_at) select 'order-events','k'||g,'{}', now()+(g||' ms')::interval from generate_series(1,6) g"
$P -c "update outbox_events set attempts=10 where msg_key='k1'"
SQL="select msg_key from outbox_events where sent_at is null and attempts < 10 order by created_at limit 3 for update skip locked"
( $P -c "begin; $SQL; select pg_sleep(3); commit;" > /tmp/A.out ) & sleep 1
$P -c "begin; $SQL; commit;" > /tmp/B.out; wait
overlap=$(comm -12 <(grep -E '^k' /tmp/A.out | sort) <(grep -E '^k' /tmp/B.out | sort) | wc -l)
[ "$overlap" -eq 0 ] || { echo "OUTBOX RELAYS OVERLAP: $overlap"; exit 1; }
cat /tmp/A.out /tmp/B.out | grep -q '^k1$' && { echo "dead-lettered row was selected"; exit 1; }
echo "all migrations + outbox locking OK"
