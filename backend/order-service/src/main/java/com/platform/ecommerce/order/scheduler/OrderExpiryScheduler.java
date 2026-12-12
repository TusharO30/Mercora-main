package com.platform.ecommerce.order.scheduler;

import com.platform.ecommerce.order.client.InventoryClient;
import com.platform.ecommerce.order.entity.Order;
import com.platform.ecommerce.order.entity.OrderItem;
import com.platform.ecommerce.order.repository.OrderItemRepository;
import com.platform.ecommerce.order.repository.OrderRepository;
import com.platform.ecommerce.order.service.OrderService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * OrderRepository.findStalePendingOrders existed but nothing ever called it, so an abandoned
 * checkout (customer starts checkout, never pays, closes the tab) stayed PENDING forever and its
 * held stock was never returned. This sweep is the safety net: the cutoff sits 30s past the 300s
 * promised to the shopper, and expireByIds' guarded WHERE means an order a payment confirms in the
 * same instant is skipped rather than expired out from under a successful payment.
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class OrderExpiryScheduler {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final InventoryClient inventoryClient;

    @Scheduled(fixedDelayString = "${order.expiry.sweep-interval-ms:30000}",
            initialDelayString = "${order.expiry.sweep-interval-ms:30000}")
    public void expireAbandonedOrders() {
        Instant cutoff = Instant.now().minusSeconds(OrderService.HOLD_TTL_SECONDS + 30);
        List<Order> stale = orderRepository.findStalePendingOrders(cutoff);
        if (stale.isEmpty()) {
            return;
        }
        for (Order order : stale) {
            // One guarded update per order, so we release stock ONLY for orders this sweep
            // actually expired (a concurrently confirmed/cancelled order matches zero rows).
            if (orderRepository.expireByIds(List.of(order.getId())) == 0) {
                continue;
            }
            for (OrderItem item : orderItemRepository.findByOrderId(order.getId())) {
                try {
                    inventoryClient.releaseHold(item.getProductId(), order.getUserId(), item.getQuantity(), true);
                } catch (RuntimeException e) {
                    log.warn("Failed to release hold for expired order {} product {}: {}",
                            order.getId(), item.getProductId(), e.toString());
                }
            }
            log.info("Expired abandoned order {}", order.getId());
        }
    }
}
