package com.platform.ecommerce.order.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Consumed from `payment-events` (see PaymentEventConsumer). Field-for-field mirror of
 * payment-service's copy, the same pattern already used for OrderPlacedEvent.
 */
public record PaymentStatusEvent(
        UUID eventId,
        UUID orderId,
        String status,   // SUCCEEDED | FAILED
        Instant occurredAt
) {}
