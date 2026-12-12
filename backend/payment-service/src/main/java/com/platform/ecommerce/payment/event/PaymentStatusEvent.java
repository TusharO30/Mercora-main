package com.platform.ecommerce.payment.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Published to `payment-events` on a genuine SUCCEEDED/FAILED transition. order-service consumes
 * it to confirm/cancel the order and commit/release the inventory hold. Field-for-field mirror of
 * order-service's copy, the same pattern already used for OrderPlacedEvent.
 */
public record PaymentStatusEvent(
        UUID eventId,
        UUID orderId,
        String status,   // SUCCEEDED | FAILED
        Instant occurredAt
) {
    public static PaymentStatusEvent of(UUID orderId, String status) {
        return new PaymentStatusEvent(UUID.randomUUID(), orderId, status, Instant.now());
    }
}
