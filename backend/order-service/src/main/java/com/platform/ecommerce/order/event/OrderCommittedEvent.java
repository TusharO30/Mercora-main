package com.platform.ecommerce.order.event;

import java.util.UUID;

/**
 * Internal application event published when an order and its transactional outbox
 * record are prepared, triggering an immediate outbox relay cycle right after database commit.
 */
public record OrderCommittedEvent(UUID orderId) {
}
