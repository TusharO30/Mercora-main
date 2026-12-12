#!/usr/bin/env bash
# Tests hold_stock_batch.lua against a REAL Redis (not a mock): atomicity, all-or-nothing, replay safety,
# stale-marker handling, and a concurrent oversell race.
#   REDIS_HOST (default localhost)  REDIS_PORT (default 6379)   - WARNING: runs FLUSHALL, point it at a throwaway Redis.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LUA="$ROOT/backend/inventory-service/src/main/resources/lua/hold_stock_batch.lua"
REL="$ROOT/backend/inventory-service/src/main/resources/lua/release_hold.lua"
R="redis-cli -h ${REDIS_HOST:-localhost} -p ${REDIS_PORT:-6379}"
run() { $R --eval "$LUA" "$@" | tr '\n' ' '; echo; }
pass=0; fail=0
check() { if [ "$2" == "$3" ]; then echo "PASS $1"; pass=$((pass+1)); else echo "FAIL $1: expected [$3] got [$2]"; fail=$((fail+1)); fi; }

$R flushall >/dev/null
$R set stock:product:A 10 >/dev/null; $R set stock:product:B 5 >/dev/null; $R set stock:product:C 1 >/dev/null
check "all lines held" "$(run rk1 stock:product:A hold:u1:A stock:product:B hold:u1:B , 480 600 2 3)" "1 2 0 "
check "A deducted" "$($R get stock:product:A)" "8"
check "B deducted" "$($R get stock:product:B)" "2"
check "replay recognised" "$(run rk1 stock:product:A hold:u1:A stock:product:B hold:u1:B , 480 600 2 3)" "2 0 0 "
check "replay does not double-deduct" "$($R get stock:product:A)" "8"
check "insufficient reports line+stock" "$(run rk2 stock:product:A hold:u2:A stock:product:C hold:u2:C , 480 600 1 5)" "0 2 1 "
check "no partial deduction (all-or-nothing)" "$($R get stock:product:A)" "8"
check "no hold created for the line that WOULD have fit" "$($R exists hold:u2:A)" "0"
check "already-held detected" "$(run rk3 stock:product:A hold:u1:A , 480 600 1)" "-1 1 0 "
check "duplicate line rejected" "$(run rk4 stock:product:A hold:u3:A stock:product:A hold:u3:A , 480 600 1 1)" "-2 2 0 "
check "missing stock key behaves as 0" "$(run rk5 stock:product:ZZZ hold:u4:ZZZ , 480 600 1)" "0 1 0 "
check "can take exactly the remaining stock" "$(run rk6 stock:product:B hold:u5:B , 480 600 2)" "1 1 0 "
check "stock reaches 0, never negative" "$($R get stock:product:B)" "0"

# stale replay marker: holds were released after a failed checkout -> same request id must NOT be honoured
$R flushall >/dev/null; $R set stock:product:S 10 >/dev/null
run rkS stock:product:S hold:uS:S , 480 600 4 >/dev/null
$R --eval "$REL" hold:uS:S stock:product:S , 4 RETURN >/dev/null
check "stale marker treated as a fresh hold" "$(run rkS stock:product:S hold:uS:S , 480 600 4)" "1 1 0 "
check "stock really deducted again (no phantom hold)" "$($R get stock:product:S)" "6"
check "genuine replay still recognised" "$(run rkS stock:product:S hold:uS:S , 480 600 4)" "2 0 0 "

# flash-sale race: 300 concurrent buyers, 50 units -> exactly 50 winners, never an oversell
$R flushall >/dev/null; $R set stock:product:HOT 50 >/dev/null
seq 1 300 | xargs -P 64 -I{} sh -c "$R --eval '$LUA' rk{} stock:product:HOT hold:u{}:HOT , 480 600 1 | head -1" > /tmp/race.txt
check "exactly 50 of 300 concurrent buyers win" "$(grep -c '^1$' /tmp/race.txt)" "50"
check "stock ends at exactly 0 (no oversell)" "$($R get stock:product:HOT)" "0"
check "exactly 50 holds exist" "$($R --scan --pattern 'hold:*' | wc -l | tr -d ' ')" "50"
echo "== $pass passed, $fail failed"; [ "$fail" -eq 0 ]
