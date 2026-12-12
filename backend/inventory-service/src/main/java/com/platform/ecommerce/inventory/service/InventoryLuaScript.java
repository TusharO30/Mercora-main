package com.platform.ecommerce.inventory.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Thin, focused wrapper around the three inventory Lua scripts. Every method
 * here executes in a single round trip and is atomic on the Redis side
 * (Redis executes Lua scripts single-threaded, so there is no interleaving
 * between concurrent hold_stock / release_hold / bulk_lock calls for the
 * same keys - this is what prevents oversell during flash sales).
 */
@Component
@RequiredArgsConstructor
public class InventoryLuaScript {

    private final RedisTemplate<String, Object> redisTemplate;
    private final DefaultRedisScript<List> holdStockScript;
    private final DefaultRedisScript<List> holdStockBatchScript;
    private final DefaultRedisScript<Long> releaseHoldScript;
    private final DefaultRedisScript<List> bulkLockScript;

    public static final long CHECKOUT_HOLD_TTL_SECONDS = 300;   // 5 minutes: what the shopper is promised
    /**
     * The Redis hold key outlives the promised 5 minutes by this much. Once a hold key's TTL fires,
     * release_hold.lua can no longer see it, so the deducted units could never be returned - a
     * permanent stock leak on every abandoned checkout. order-service's expiry sweeper releases
     * abandoned orders at ~330s; this grace keeps the key alive long enough for that to succeed.
     */
    public static final long HOLD_KEY_GRACE_SECONDS = 180;
    public static final long BULK_LOCK_TTL_SECONDS = 7200;      // 2 hours

    public enum HoldResult { SUCCESS, INSUFFICIENT_STOCK, ALREADY_HELD }

    public record HoldOutcome(HoldResult result, long stockValue) {}

    public static String stockKey(String productId) {
        return "stock:product:{" + productId + "}";
    }

    public static String holdKey(String userId, String productId) {
        return "hold:user:" + userId + ":product:{" + productId + "}";
    }

    public static String bulkLockKey(String productId, String userId) {
        return "bulk:lock:{" + productId + "}:user:" + userId;
    }

    /**
     * Atomically deducts stock and creates a 5-minute checkout hold for a
     * flash-sale purchase.
     */
    public HoldOutcome holdStock(String productId, String userId, int quantity) {
        String stockKey = stockKey(productId);
        String holdKey = holdKey(userId, productId);

        @SuppressWarnings("unchecked")
        List<Long> raw = redisTemplate.execute(
                holdStockScript,
                List.of(stockKey, holdKey),
                String.valueOf(quantity),
                String.valueOf(CHECKOUT_HOLD_TTL_SECONDS + HOLD_KEY_GRACE_SECONDS)
        );

        long code = raw.get(0);
        long value = raw.get(1);

        return switch ((int) code) {
            case 1 -> new HoldOutcome(HoldResult.SUCCESS, value);
            case -1 -> new HoldOutcome(HoldResult.ALREADY_HELD, value);
            default -> new HoldOutcome(HoldResult.INSUFFICIENT_STOCK, value);
        };
    }

    /** Releases a hold. If the order was cancelled or the hold expired, stock is returned. */
    /** Result of an all-or-nothing batch hold. {@code index} is 1-based; 0 when not applicable. */
    public enum BatchResult { ALL_HELD, REPLAY, INSUFFICIENT_STOCK, ALREADY_HELD, DUPLICATE_LINE }

    public record BatchOutcome(BatchResult result, int index, long stockValue) {}

    /**
     * One atomic Redis call for the whole cart (see hold_stock_batch.lua). {@code requestId} must be
     * the same across retries of one logical checkout so a retry after a timeout cannot deduct twice.
     */
    public BatchOutcome holdBatch(String userId, String requestId, java.util.List<HoldBatchPlan.Line> lines) {
        java.util.List<String> keys = new java.util.ArrayList<>(1 + lines.size() * 2);
        keys.add("holdbatch:" + userId + ":" + requestId);
        java.util.List<String> argv = new java.util.ArrayList<>(2 + lines.size());
        argv.add(String.valueOf(CHECKOUT_HOLD_TTL_SECONDS + HOLD_KEY_GRACE_SECONDS));
        // The replay marker only needs to outlive client retries, not the hold itself.
        argv.add(String.valueOf(CHECKOUT_HOLD_TTL_SECONDS + HOLD_KEY_GRACE_SECONDS));
        for (HoldBatchPlan.Line line : lines) {
            keys.add(stockKey(line.productId()));
            keys.add(holdKey(userId, line.productId()));
            argv.add(String.valueOf(line.quantity()));
        }

        @SuppressWarnings("unchecked")
        List<Long> raw = redisTemplate.execute(holdStockBatchScript, keys, argv.toArray());

        int code = raw.get(0).intValue();
        int index = raw.get(1).intValue();
        long value = raw.get(2);
        return switch (code) {
            case 1 -> new BatchOutcome(BatchResult.ALL_HELD, index, value);
            case 2 -> new BatchOutcome(BatchResult.REPLAY, 0, value);
            case -1 -> new BatchOutcome(BatchResult.ALREADY_HELD, index, value);
            case -2 -> new BatchOutcome(BatchResult.DUPLICATE_LINE, index, value);
            default -> new BatchOutcome(BatchResult.INSUFFICIENT_STOCK, index, value);
        };
    }

    public boolean releaseHold(String productId, String userId, int expectedQty, boolean returnStock) {
        String holdKey = holdKey(userId, productId);
        String stockKey = stockKey(productId);

        Long result = redisTemplate.execute(
                releaseHoldScript,
                List.of(holdKey, stockKey),
                String.valueOf(expectedQty),
                returnStock ? "RETURN" : "CONSUME"
        );

        return result != null && result == 1L;
    }

    /**
     * Releases a bulk lock following an admin approve/reject decision.
     * Reuses release_hold.lua - the script is agnostic to key naming, it
     * only cares about the held-quantity semantics (DEL the lock key;
     * INCRBY stock back only if returnStock is set) - so the same atomic
     * operation that services checkout-hold expiry also correctly services
     * bulk-lock approval (returnStock=false, stock stays deducted as part
     * of the now-confirmed bulk order) and rejection (returnStock=true).
     */
    public boolean releaseBulkLock(String productId, String userId, int expectedQty, boolean returnStock) {
        String lockKey = bulkLockKey(productId, userId);
        String stockKey = stockKey(productId);

        Long result = redisTemplate.execute(
                releaseHoldScript,
                List.of(lockKey, stockKey),
                String.valueOf(expectedQty),
                returnStock ? "RETURN" : "CONSUME"
        );

        return result != null && result == 1L;
    }

    /** Places a 2-hour bulk-order lock pending admin approval. */
    public HoldOutcome bulkLock(String productId, String userId, int quantity) {
        String stockKey = stockKey(productId);
        String lockKey = bulkLockKey(productId, userId);

        @SuppressWarnings("unchecked")
        List<Long> raw = redisTemplate.execute(
                bulkLockScript,
                List.of(stockKey, lockKey),
                String.valueOf(quantity),
                String.valueOf(BULK_LOCK_TTL_SECONDS)
        );

        long code = raw.get(0);
        long value = raw.get(1);

        return switch ((int) code) {
            case 1 -> new HoldOutcome(HoldResult.SUCCESS, value);
            case -1 -> new HoldOutcome(HoldResult.ALREADY_HELD, value);
            default -> new HoldOutcome(HoldResult.INSUFFICIENT_STOCK, value);
        };
    }
}
