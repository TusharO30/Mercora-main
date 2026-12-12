package com.platform.ecommerce.order.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.UUID;

/**
 * Makes POST /orders safe to retry. A client that times out and retries (or double-clicks) with the
 * same Idempotency-Key gets the ORIGINAL order back instead of a second order and a second hold.
 */
@Component
@RequiredArgsConstructor
public class OrderIdempotencyStore {

    public enum State { ACQUIRED, IN_PROGRESS, DONE }

    public record Begin(State state, UUID orderId) {}

    private static final Duration IN_PROGRESS_TTL = Duration.ofSeconds(60);
    private static final Duration DONE_TTL = Duration.ofHours(24);

    private final RedisTemplate<String, Object> redisTemplate;

    public Begin begin(UUID userId, String key) {
        String redisKey = redisKey(userId, key);
        for (int attempt = 0; attempt < 2; attempt++) {
            if (Boolean.TRUE.equals(redisTemplate.opsForValue().setIfAbsent(redisKey, IdempotencyKeys.IN_PROGRESS, IN_PROGRESS_TTL))) {
                return new Begin(State.ACQUIRED, null);
            }
            Object current = redisTemplate.opsForValue().get(redisKey);
            if (current == null) {
                continue; // expired between the two calls: try to acquire again
            }
            UUID orderId = IdempotencyKeys.parseDone(String.valueOf(current));
            return orderId != null ? new Begin(State.DONE, orderId) : new Begin(State.IN_PROGRESS, null);
        }
        return new Begin(State.IN_PROGRESS, null);
    }

    public void complete(UUID userId, String key, UUID orderId) {
        redisTemplate.opsForValue().set(redisKey(userId, key), IdempotencyKeys.doneValue(orderId), DONE_TTL);
    }

    /** The attempt failed: release the key so the client can retry with it. */
    public void abort(UUID userId, String key) {
        redisTemplate.delete(redisKey(userId, key));
    }

    private static String redisKey(UUID userId, String key) {
        return "idem:order:" + userId + ":" + key;
    }
}
