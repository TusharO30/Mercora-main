package com.platform.ecommerce.order.service;

import com.platform.ecommerce.order.client.AiServiceClient;
import com.platform.ecommerce.order.client.InventoryClient;
import com.platform.ecommerce.order.dto.CartDtos.CartItem;
import com.platform.ecommerce.order.dto.OrderDtos.LineItem;
import com.platform.ecommerce.order.dto.OrderDtos.PlaceOrderResponse;
import com.platform.ecommerce.order.entity.Order;
import com.platform.ecommerce.order.entity.Order.OrderStatus;
import com.platform.ecommerce.order.entity.OrderItem;
import com.platform.ecommerce.order.exception.InsufficientStockException;
import com.platform.ecommerce.order.exception.InvalidIdempotencyKeyException;
import com.platform.ecommerce.order.exception.RequestInProgressException;
import com.platform.ecommerce.order.exception.OrderAccessDeniedException;
import com.platform.ecommerce.order.exception.OrderNotFoundException;
import com.platform.ecommerce.order.repository.OrderItemRepository;
import com.platform.ecommerce.order.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Flash-sale checkout flow:
 *   1. (Gateway already applied its per-client rate limit before this is reached)
 *   2. Atomic Redis Lua hold per line item (deduct + 5-min hold)
 *   3. If any line item fails, roll back the holds already placed for this order
 *   4. Persist the PENDING order + items + an outbox row (one short DB transaction)
 *   5. OutboxRelay publishes OrderPlacedEvent to Kafka (Payment Service picks it up)
 *   6. Payment outcome arrives on `payment-events` (PaymentEventConsumer) and confirms or cancels
 *      the order; OrderExpiryScheduler expires any order that never got an outcome.
 *
 * Steps 2-3 and 5 are deliberately OUTSIDE any @Transactional boundary: they are blocking network
 * calls (WebClient .block(), a Kafka send), one per cart line. Wrapping the whole method in
 * @Transactional - as the original did - held a pooled DB connection checked out for the full
 * duration of that network I/O, which starves the connection pool long before the database itself
 * is the bottleneck. Only the actual writes, in OrderPersistenceService#persist, run in a
 * transaction.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class OrderService {

    private final CartService cartService;
    private final InventoryClient inventoryClient;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderPersistenceService orderPersistenceService;
    private final ProductPriceClient productPriceClient;
    private final OrderIdempotencyStore idempotencyStore;
    private final AiServiceClient aiServiceClient;

    public static final long HOLD_TTL_SECONDS = 300;

    public PlaceOrderResponse placeOrder(UUID userId) {
        return placeOrder(userId, null);
    }

    /**
     * @param idempotencyKey optional client-supplied key. The same key from the same user returns the
     *                       original order instead of placing a second one (safe retry / double click).
     */
    public PlaceOrderResponse placeOrder(UUID userId, String idempotencyKey) {
        if (idempotencyKey == null) {
            return doPlaceOrder(userId, UUID.randomUUID().toString());
        }
        if (!IdempotencyKeys.isValid(idempotencyKey)) {
            throw new InvalidIdempotencyKeyException();
        }
        OrderIdempotencyStore.Begin begin = idempotencyStore.begin(userId, idempotencyKey);
        switch (begin.state()) {
            case DONE:
                return getOrder(begin.orderId(), userId, false);
            case IN_PROGRESS:
                throw new RequestInProgressException();
            default:
                break;
        }
        try {
            // The key doubles as the inventory hold request id, so a retry after a crash REPLAYS the hold
            // (answered as a success without deducting stock again) instead of colliding with it.
            PlaceOrderResponse response = doPlaceOrder(userId, idempotencyKey);
            idempotencyStore.complete(userId, idempotencyKey, response.orderId());
            return response;
        } catch (RuntimeException ex) {
            idempotencyStore.abort(userId, idempotencyKey);
            throw ex;
        }
    }

    private PlaceOrderResponse doPlaceOrder(UUID userId, String holdRequestId) {
        List<CartItem> cartItems = cartService.getItems(userId);
        if (cartItems.isEmpty()) {
            throw new IllegalStateException("Cart is empty");
        }

        // ONE call holds every line, all-or-nothing: no per-line round trips and nothing to roll back
        // when stock is short (a failed batch changes no stock at all).
        List<InventoryClient.BatchLine> lines = cartItems.stream()
                .map(i -> new InventoryClient.BatchLine(i.productId(), i.quantity()))
                .toList();
        InventoryClient.BatchHoldResult hold = inventoryClient.holdBatch(userId, holdRequestId, lines);
        if (hold == null || !hold.success()) {
            UUID product = hold != null && hold.failedProductId() != null ? hold.failedProductId() : cartItems.get(0).productId();
            throw new InsufficientStockException(product, hold != null ? hold.message() : "no response from inventory");
        }
        List<HeldItem> heldItems = cartItems.stream().map(i -> new HeldItem(i.productId(), i.quantity())).toList();

        Order saved;
        List<LineItem> lineItems = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        try {
            // ONE call prices every line; any unavailable product fails the whole order.
            Map<UUID, BigDecimal> prices = productPriceClient.getPrices(heldItems.stream().map(HeldItem::productId).toList());
            for (HeldItem held : heldItems) {
                BigDecimal unitPrice = prices.get(held.productId());
                lineItems.add(new LineItem(held.productId(), held.quantity(), unitPrice));
                total = total.add(unitPrice.multiply(BigDecimal.valueOf(held.quantity())));
            }
            // order + items + outbox event, one short transaction
            saved = orderPersistenceService.persist(userId, lineItems, total);

            // Optional non-blocking AI fraud risk assessment
            try {
                AiServiceClient.FraudCheckResponse fraud = aiServiceClient.checkFraud(saved.getId(), userId, total, heldItems.size());
                if (fraud != null && "HIGH".equalsIgnoreCase(fraud.risk_level())) {
                    log.warn("Order {} flagged with elevated fraud risk (score: {}): {}", saved.getId(), fraud.risk_score(), fraud.signals());
                }
            } catch (Exception ex) {
                log.debug("AI fraud assessment skipped or timed out: {}", ex.getMessage());
            }
        } catch (RuntimeException ex) {
            // Stock is already held; give every unit back, otherwise it stays held with no order that
            // will ever release it. (The inventory replay marker is discarded automatically once the
            // holds are gone, so a retry with the same key re-holds properly.)
            releaseAll(heldItems, userId);
            throw ex;
        }

        cartService.clear(userId);
        return toResponse(saved, total, lineItems);
    }

    public PlaceOrderResponse getOrder(UUID orderId, UUID callerId, boolean admin) {
        Order order = orderRepository.findById(orderId).orElseThrow(() -> new OrderNotFoundException(orderId));
        if (!OrderAccessPolicy.canView(order.getUserId(), callerId, admin)) {
            throw new OrderAccessDeniedException(orderId);
        }
        return toResponse(order, orderItemRepository.findByOrderId(orderId));
    }

    /** One query for the orders + one for ALL their items (was one items-query per order). */
    public List<PlaceOrderResponse> getOrdersForUser(UUID userId) {
        List<Order> orders = orderRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (orders.isEmpty()) {
            return List.of();
        }
        List<UUID> orderIds = orders.stream().map(Order::getId).toList();
        Map<UUID, List<OrderItem>> itemsByOrder = orderItemRepository.findByOrderIdIn(orderIds).stream()
                .collect(Collectors.groupingBy(OrderItem::getOrderId, HashMap::new, Collectors.toList()));
        return orders.stream()
                .map(o -> toResponse(o, itemsByOrder.getOrDefault(o.getId(), List.of())))
                .toList();
    }

    public void cancelOrder(UUID orderId, UUID callerId, boolean admin) {
        Order order = orderRepository.findById(orderId).orElseThrow(() -> new OrderNotFoundException(orderId));
        if (!OrderAccessPolicy.canCancel(order.getUserId(), callerId, admin)) {
            throw new OrderAccessDeniedException(orderId);
        }
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new IllegalStateException("Only PENDING orders can be cancelled");
        }
        // Guarded update: if the expiry sweep or a payment outcome got there first, this is a no-op.
        if (orderRepository.cancelById(orderId) == 0) {
            throw new IllegalStateException("Only PENDING orders can be cancelled");
        }
        // The order's own user_id is the source of truth for whose hold this releases - an admin
        // cancelling for a customer must not release a hold keyed under the admin's id.
        releaseItems(orderId, order.getUserId(), true);
    }

    /**
     * Payment SUCCEEDED: commit the sale and release the hold accounting WITHOUT returning the
     * units to live stock - they are gone for good. Before this existed nothing ever called
     * releaseHold with returnStock=false, so a successful payment never consumed inventory.
     */
    public void confirmOrder(UUID orderId) {
        if (orderRepository.confirmById(orderId) == 0) {
            log.info("confirmOrder no-op for {}: already left PENDING (expired/cancelled/confirmed)", orderId);
            return;
        }
        Order order = orderRepository.findById(orderId).orElseThrow(() -> new OrderNotFoundException(orderId));
        releaseItems(orderId, order.getUserId(), false);
    }

    /** Payment FAILED: release the hold and return the units to the shelf. */
    public void cancelForFailedPayment(UUID orderId) {
        if (orderRepository.cancelById(orderId) == 0) {
            log.info("cancelForFailedPayment no-op for {}: already left PENDING", orderId);
            return;
        }
        Order order = orderRepository.findById(orderId).orElseThrow(() -> new OrderNotFoundException(orderId));
        releaseItems(orderId, order.getUserId(), true);
    }

    private void releaseItems(UUID orderId, UUID holderUserId, boolean returnStock) {
        for (OrderItem item : orderItemRepository.findByOrderId(orderId)) {
            inventoryClient.releaseHold(item.getProductId(), holderUserId, item.getQuantity(), returnStock);
        }
    }

    private void releaseAll(List<HeldItem> held, UUID userId) {
        for (HeldItem h : held) {
            inventoryClient.releaseHold(h.productId(), userId, h.quantity(), true);
        }
    }

    private PlaceOrderResponse toResponse(Order order, List<OrderItem> items) {
        List<LineItem> lineItems = items.stream()
                .map(i -> new LineItem(i.getProductId(), i.getQuantity(), i.getUnitPrice()))
                .toList();
        return toResponse(order, order.getTotalAmount(), lineItems);
    }

    private PlaceOrderResponse toResponse(Order order, BigDecimal total, List<LineItem> lineItems) {
        return new PlaceOrderResponse(order.getId(), order.getStatus(), total, lineItems,
                order.getCreatedAt(), order.getCreatedAt().plusSeconds(HOLD_TTL_SECONDS));
    }

    private record HeldItem(UUID productId, int quantity) {}
}
