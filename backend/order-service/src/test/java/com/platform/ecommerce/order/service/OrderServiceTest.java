package com.platform.ecommerce.order.service;

import com.platform.ecommerce.order.client.InventoryClient;
import com.platform.ecommerce.order.client.InventoryClient.BatchHoldResult;
import com.platform.ecommerce.order.dto.CartDtos.CartItem;
import com.platform.ecommerce.order.dto.OrderDtos.PlaceOrderResponse;
import com.platform.ecommerce.order.entity.Order;
import com.platform.ecommerce.order.entity.Order.OrderStatus;
import com.platform.ecommerce.order.exception.InsufficientStockException;
import com.platform.ecommerce.order.exception.InvalidIdempotencyKeyException;
import com.platform.ecommerce.order.exception.RequestInProgressException;
import com.platform.ecommerce.order.repository.OrderItemRepository;
import com.platform.ecommerce.order.repository.OrderRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock private CartService cartService;
    @Mock private InventoryClient inventoryClient;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderItemRepository orderItemRepository;
    @Mock private OrderPersistenceService orderPersistenceService;
    @Mock private ProductPriceClient productPriceClient;
    @Mock private OrderIdempotencyStore idempotencyStore;

    private OrderService orderService;
    private final UUID userId = UUID.randomUUID();
    private final UUID productA = UUID.randomUUID();
    private final UUID productB = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        orderService = new OrderService(cartService, inventoryClient, orderRepository, orderItemRepository,
                orderPersistenceService, productPriceClient, idempotencyStore);
    }

    private static BatchHoldResult held() {
        return new BatchHoldResult(true, "SUCCESS", null, 0, "held");
    }

    @Test
    void placeOrder_whenStockIsShort_failsWithoutTouchingStockOrPersisting() {
        when(cartService.getItems(userId)).thenReturn(List.of(new CartItem(productA, 1), new CartItem(productB, 1)));
        when(inventoryClient.holdBatch(eq(userId), anyString(), anyList()))
                .thenReturn(new BatchHoldResult(false, "INSUFFICIENT_STOCK", productB, 0, "out of stock"));

        assertThatThrownBy(() -> orderService.placeOrder(userId))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining(productB.toString());

        // The batch hold is all-or-nothing: a failed batch deducted nothing, so there is nothing to
        // release, nothing to persist, and the cart must be left intact for the customer.
        verify(inventoryClient, never()).releaseHold(any(), any(), anyInt(), anyBoolean());
        verifyNoInteractions(orderPersistenceService, productPriceClient);
        verify(cartService, never()).clear(any());
    }

    @Test
    void placeOrder_withEmptyCart_throwsIllegalState() {
        when(cartService.getItems(userId)).thenReturn(List.of());

        assertThatThrownBy(() -> orderService.placeOrder(userId)).isInstanceOf(IllegalStateException.class);

        verifyNoInteractions(inventoryClient);
    }

    @Test
    void placeOrder_whenPriceLookupFails_releasesEveryHold() {
        when(cartService.getItems(userId)).thenReturn(List.of(new CartItem(productA, 2), new CartItem(productB, 1)));
        when(inventoryClient.holdBatch(eq(userId), anyString(), anyList())).thenReturn(held());
        when(productPriceClient.getPrices(anyCollection())).thenThrow(new IllegalStateException("Product gone"));

        assertThatThrownBy(() -> orderService.placeOrder(userId)).isInstanceOf(IllegalStateException.class);

        // Stock was already held: every unit must go back, or it stays held with no order to release it.
        verify(inventoryClient).releaseHold(productA, userId, 2, true);
        verify(inventoryClient).releaseHold(productB, userId, 1, true);
        verifyNoInteractions(orderPersistenceService);
        verify(cartService, never()).clear(any());
    }

    @Test
    void placeOrder_success_makesOneHoldCallAndOnePriceCall_andClearsTheCart() {
        UUID orderId = UUID.randomUUID();
        when(cartService.getItems(userId)).thenReturn(List.of(new CartItem(productA, 2), new CartItem(productB, 1)));
        when(inventoryClient.holdBatch(eq(userId), anyString(), anyList())).thenReturn(held());
        when(productPriceClient.getPrices(anyCollection()))
                .thenReturn(Map.of(productA, new BigDecimal("10.00"), productB, new BigDecimal("5.50")));
        when(orderPersistenceService.persist(eq(userId), anyList(), eq(new BigDecimal("25.50"))))
                .thenReturn(Order.builder().id(orderId).userId(userId).status(OrderStatus.PENDING)
                        .totalAmount(new BigDecimal("25.50")).createdAt(Instant.now()).build());

        PlaceOrderResponse response = orderService.placeOrder(userId);

        assertThat(response.orderId()).isEqualTo(orderId);
        assertThat(response.totalAmount()).isEqualByComparingTo("25.50");
        // The whole point of batching: 2 cart lines, but ONE call to each downstream service.
        verify(inventoryClient, times(1)).holdBatch(eq(userId), anyString(), anyList());
        verify(productPriceClient, times(1)).getPrices(anyCollection());
        verify(cartService).clear(userId);
    }

    @Test
    void placeOrder_withKnownIdempotencyKey_returnsTheOriginalOrder_andDoesNotHoldAgain() {
        String key = "retry-key-12345678";
        UUID orderId = UUID.randomUUID();
        when(idempotencyStore.begin(userId, key)).thenReturn(new OrderIdempotencyStore.Begin(OrderIdempotencyStore.State.DONE, orderId));
        when(orderRepository.findById(orderId)).thenReturn(java.util.Optional.of(
                Order.builder().id(orderId).userId(userId).status(OrderStatus.PENDING)
                        .totalAmount(new BigDecimal("9.00")).createdAt(Instant.now()).build()));
        when(orderItemRepository.findByOrderId(orderId)).thenReturn(List.of());

        PlaceOrderResponse response = orderService.placeOrder(userId, key);

        assertThat(response.orderId()).isEqualTo(orderId);
        verifyNoInteractions(inventoryClient, cartService, orderPersistenceService);
    }

    @Test
    void placeOrder_withKeyAlreadyInProgress_isRejected() {
        String key = "retry-key-12345678";
        when(idempotencyStore.begin(userId, key)).thenReturn(new OrderIdempotencyStore.Begin(OrderIdempotencyStore.State.IN_PROGRESS, null));

        assertThatThrownBy(() -> orderService.placeOrder(userId, key)).isInstanceOf(RequestInProgressException.class);

        verifyNoInteractions(inventoryClient);
    }

    @Test
    void placeOrder_withMalformedKey_isRejectedBeforeAnythingHappens() {
        assertThatThrownBy(() -> orderService.placeOrder(userId, "bad key!")).isInstanceOf(InvalidIdempotencyKeyException.class);

        verifyNoInteractions(idempotencyStore, inventoryClient);
    }

    @Test
    void placeOrder_whenAttemptFails_releasesTheIdempotencyKeySoTheClientCanRetry() {
        String key = "retry-key-12345678";
        when(idempotencyStore.begin(userId, key)).thenReturn(new OrderIdempotencyStore.Begin(OrderIdempotencyStore.State.ACQUIRED, null));
        when(cartService.getItems(userId)).thenReturn(List.of());

        assertThatThrownBy(() -> orderService.placeOrder(userId, key)).isInstanceOf(IllegalStateException.class);

        verify(idempotencyStore).abort(userId, key);
        verify(idempotencyStore, never()).complete(any(), anyString(), any());
    }
}
