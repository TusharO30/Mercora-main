package com.platform.ecommerce.order.service;

import java.util.UUID;
import java.util.regex.Pattern;

/** Pure helpers for the Idempotency-Key header and the value stored for it. */
public final class IdempotencyKeys {

    private static final Pattern VALID = Pattern.compile("[A-Za-z0-9_-]{8,64}");
    private static final String DONE_PREFIX = "O:";
    public static final String IN_PROGRESS = "P";

    private IdempotencyKeys() {}

    /** Restricted alphabet: the key becomes part of a Redis key and of the inventory hold request id. */
    public static boolean isValid(String key) {
        return key != null && VALID.matcher(key).matches();
    }

    public static String doneValue(UUID orderId) {
        return DONE_PREFIX + orderId;
    }

    /** The order id stored for a completed request, or null when the value is missing / in progress / corrupt. */
    public static UUID parseDone(String value) {
        if (value == null || !value.startsWith(DONE_PREFIX)) return null;
        try {
            return UUID.fromString(value.substring(DONE_PREFIX.length()));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
