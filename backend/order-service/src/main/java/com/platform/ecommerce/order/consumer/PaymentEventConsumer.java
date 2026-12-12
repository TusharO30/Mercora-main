package com.platform.ecommerce.order.consumer;

import com.platform.ecommerce.order.event.PaymentStatusEvent;
import com.platform.ecommerce.order.service.OrderService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.Acknowledgment;
import org.springframework.stereotype.Component;

/**
 * Closes the checkout loop: payment-service publishes SUCCEEDED/FAILED here, and this is what
 * actually confirms the order and commits (or releases) the inventory hold. Handling is
 * idempotent (guarded PENDING-only transitions), so redelivery is harmless.
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class PaymentEventConsumer {

    private final OrderService orderService;

    @KafkaListener(topics = "payment-events", groupId = "${spring.kafka.consumer.group-id:order-service}",
            containerFactory = "paymentEventListenerContainerFactory")
    public void onPaymentStatusChanged(ConsumerRecord<String, PaymentStatusEvent> record, Acknowledgment ack) {
        PaymentStatusEvent event = record.value();
        log.info("Received PaymentStatusEvent order={} status={}", event.orderId(), event.status());
        switch (event.status()) {
            case "SUCCEEDED" -> orderService.confirmOrder(event.orderId());
            case "FAILED" -> orderService.cancelForFailedPayment(event.orderId());
            default -> log.warn("Unknown payment status '{}' for order {}, ignoring", event.status(), event.orderId());
        }
        // Only reached on success: an exception propagates to the error handler (3 retries, then DLQ).
        ack.acknowledge();
    }
}
