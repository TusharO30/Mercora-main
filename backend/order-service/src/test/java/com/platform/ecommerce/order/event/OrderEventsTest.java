package com.platform.ecommerce.order.event;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class OrderEventsTest {

    @Test
    void occurredAt_isExactlyTheOrdersCreatedAt() {
        // payments.order_created_at (copied from occurredAt) + order_id is a foreign key to
        // orders(id, created_at). Any other timestamp here breaks every payment insert.
        Instant createdAt = Instant.parse("2026-10-29T10:15:30.123456Z");
        UUID orderId = UUID.randomUUID();
        OrderPlacedEvent e = OrderEvents.placed(orderId, UUID.randomUUID(), new BigDecimal("25.50"), createdAt,
                List.of(new OrderPlacedEvent.Item(UUID.randomUUID(), 2, new BigDecimal("10.00"))));

        assertEquals(createdAt, e.occurredAt());
        assertEquals(orderId, e.orderId());
        assertEquals(new BigDecimal("25.50"), e.totalAmount());
        assertEquals(1, e.items().size());
    }

    @Test
    void eachEventGetsItsOwnId() {
        Instant t = Instant.now();
        OrderPlacedEvent a = OrderEvents.placed(UUID.randomUUID(), UUID.randomUUID(), BigDecimal.ONE, t, List.of());
        OrderPlacedEvent b = OrderEvents.placed(UUID.randomUUID(), UUID.randomUUID(), BigDecimal.ONE, t, List.of());
        assertNotEquals(a.eventId(), b.eventId());
    }
}
