package com.platform.ecommerce.order.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.platform.ecommerce.order.dto.OrderDtos.LineItem;
import com.platform.ecommerce.order.entity.Order;
import com.platform.ecommerce.order.entity.Order.OrderStatus;
import com.platform.ecommerce.order.entity.OrderItem;
import com.platform.ecommerce.order.entity.OutboxEvent;
import com.platform.ecommerce.order.event.OrderCommittedEvent;
import com.platform.ecommerce.order.event.OrderEvents;
import com.platform.ecommerce.order.event.OrderPlacedEvent;
import com.platform.ecommerce.order.repository.OrderItemRepository;
import com.platform.ecommerce.order.repository.OrderRepository;
import com.platform.ecommerce.order.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * The ONLY @Transactional step of checkout: the order, its line items, and the "order placed" outbox
 * row are written atomically. Either all three exist or none do, so an order can never be left without
 * its event (the old code published to Kafka after commit with no retry). Split into its own bean
 * because Spring's proxy-based @Transactional does not apply to calls within the same class.
 */
@Service
@RequiredArgsConstructor
class OrderPersistenceService {

    static final String ORDER_EVENTS_TOPIC = "order-events";

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher applicationEventPublisher;

    @Transactional
    Order persist(UUID userId, List<LineItem> lineItems, BigDecimal total) {
        // Postgres keeps microseconds. Truncate here so the value we publish is EXACTLY what is stored:
        // payments reference orders by (id, created_at) and an off-by-nanoseconds value breaks that join.
        Instant createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);

        Order saved = orderRepository.save(Order.builder()
                .userId(userId)
                .status(OrderStatus.PENDING)
                .totalAmount(total)
                .createdAt(createdAt)
                .build());

        for (LineItem li : lineItems) {
            orderItemRepository.save(OrderItem.builder()
                    .orderId(saved.getId())
                    .orderCreatedAt(saved.getCreatedAt())
                    .productId(li.productId())
                    .quantity(li.quantity())
                    .unitPrice(li.unitPrice())
                    .build());
        }

        List<OrderPlacedEvent.Item> eventItems = lineItems.stream()
                .map(li -> new OrderPlacedEvent.Item(li.productId(), li.quantity(), li.unitPrice()))
                .toList();
        OrderPlacedEvent event = OrderEvents.placed(saved.getId(), userId, total, saved.getCreatedAt(), eventItems);
        try {
            // keyed by orderId so all events for an order stay ordered on one partition
            outboxEventRepository.save(OutboxEvent.of(ORDER_EVENTS_TOPIC, saved.getId().toString(),
                    objectMapper.writeValueAsString(event)));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not serialise order event", e);
        }
        applicationEventPublisher.publishEvent(new OrderCommittedEvent(saved.getId()));
        return saved;
    }
}
