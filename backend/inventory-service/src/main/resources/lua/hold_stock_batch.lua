-- hold_stock_batch.lua
-- Places holds for SEVERAL products in ONE atomic step: either every line is held, or none is.
-- Replaces N sequential hold calls (N network round trips + a rollback dance on failure).
--
-- KEYS[1]        = replay marker  holdbatch:{userId}:{requestId}
-- KEYS[2*i]      = stock:product:{productId_i}
-- KEYS[2*i+1]    = hold:user:{userId}:product:{productId_i}          (i = 1..n)
--
-- ARGV[1]        = hold key TTL seconds
-- ARGV[2]        = replay marker TTL seconds
-- ARGV[2+i]      = quantity for line i
--
-- Returns {code, index, value}:
--   { 1, n, 0 }      all n lines held
--   { 2, 0, 0 }      REPLAY: this requestId was already applied AND its holds still exist (a client
--                    retry after a timeout); nothing is deducted a second time
--   { 0, i, stock }  line i has insufficient stock (nothing was changed)
--   {-1, i, 0 }      line i already has an active hold by this user (nothing was changed)
--   {-2, i, 0 }      line i duplicates an earlier line's product (nothing was changed)
--
-- All keys must live on one Redis node (true for a single instance / sentinel). For Redis Cluster
-- they would need a shared hash tag.

local replayKey = KEYS[1]
local n = (#KEYS - 1) / 2

-- A replay marker only counts while the holds it created STILL EXIST with the same quantities.
-- If the checkout failed afterwards and its holds were released (stock returned), the marker is
-- stale: honouring it would report "held" with nothing actually reserved (an oversell). So verify,
-- and discard a stale marker.
if redis.call('EXISTS', replayKey) == 1 then
    local intact = true
    for i = 1, n do
        if redis.call('GET', KEYS[2 * i + 1]) ~= ARGV[2 + i] then
            intact = false
            break
        end
    end
    if intact then
        return {2, 0, 0}
    end
    redis.call('DEL', replayKey)
end

local ttl = tonumber(ARGV[1])
local replayTtl = tonumber(ARGV[2])

-- Phase 1: validate every line BEFORE changing anything.
local seen = {}
for i = 1, n do
    local stockKey = KEYS[2 * i]
    local holdKey = KEYS[2 * i + 1]
    local qty = tonumber(ARGV[2 + i])

    if seen[holdKey] then
        return {-2, i, 0}
    end
    seen[holdKey] = true

    if redis.call('EXISTS', holdKey) == 1 then
        return {-1, i, 0}
    end

    local current = tonumber(redis.call('GET', stockKey) or '0')
    if current < qty then
        return {0, i, current}
    end
end

-- Phase 2: apply. Redis runs the whole script single-threaded, so no other client can interleave.
for i = 1, n do
    local qty = tonumber(ARGV[2 + i])
    redis.call('DECRBY', KEYS[2 * i], qty)
    redis.call('SET', KEYS[2 * i + 1], qty, 'EX', ttl)
end
redis.call('SET', replayKey, '1', 'EX', replayTtl)

return {1, n, 0}
