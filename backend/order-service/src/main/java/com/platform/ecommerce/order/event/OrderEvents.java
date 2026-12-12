package com.platform.ecommerce.order.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class OrderEvents {

    private OrderEvents() {}

    /**
     * Builds the "order placed" event with occurredAt = the order's own created_at.
     *
     * This is load-bearing: payment-service stores {@code occurredAt} as payments.order_created_at, and
     * that column is half of a foreign key to orders(id, created_at). The event used to be stamped with
     * a LATER Instant.now(), so the two timestamps could never match and every payment insert would
     * have violated the foreign key.
     */
    public static OrderPlacedEvent placed(UUID orderId, UUID userId, BigDecimal total,
                                          Instant orderCreatedAt, List<OrderPlacedEvent.Item> items) {
        return new OrderPlacedEvent(UUID.randomUUID(), orderId, userId, total, items, orderCreatedAt);
    }
}
