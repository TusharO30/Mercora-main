package com.platform.ecommerce.payment.service;

import com.platform.ecommerce.payment.entity.Payment;
import com.platform.ecommerce.payment.entity.Payment.PaymentStatus;
import com.platform.ecommerce.payment.event.OrderPlacedEvent;
import com.platform.ecommerce.payment.event.PaymentStatusEvent;
import com.platform.ecommerce.payment.repository.PaymentRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import com.platform.ecommerce.payment.exception.OrderNotFoundException;
import com.platform.ecommerce.payment.exception.PaymentAccessDeniedException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock private PaymentRepository paymentRepository;
    @Mock private KafkaTemplate<String, PaymentStatusEvent> kafkaTemplate;

    @Test
    void applyWebhookUpdate_neverRegressesFromSucceededToInitiated() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);

        Payment succeeded = Payment.builder()
                .id(UUID.randomUUID())
                .orderId(UUID.randomUUID())
                .providerReference("ref-123")
                .status(PaymentStatus.SUCCEEDED)
                .amount(new BigDecimal("50.00"))
                .version(3L)
                .build();

        when(paymentRepository.findByProviderReference("ref-123")).thenReturn(Optional.of(succeeded));

        Payment result = service.applyWebhookUpdate("ref-123", PaymentStatus.INITIATED);

        assertThat(result.getStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        verify(paymentRepository, never()).save(any());
        verifyNoInteractions(kafkaTemplate);
    }

    @Test
    void applyWebhookUpdate_duplicateTerminalWebhook_doesNotPublishASecondEvent() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);
        Payment succeeded = Payment.builder()
                .id(UUID.randomUUID()).orderId(UUID.randomUUID()).providerReference("ref-dup")
                .status(PaymentStatus.SUCCEEDED).amount(new BigDecimal("50.00")).version(2L).build();
        when(paymentRepository.findByProviderReference("ref-dup")).thenReturn(Optional.of(succeeded));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));

        service.applyWebhookUpdate("ref-dup", PaymentStatus.SUCCEEDED);

        verifyNoInteractions(kafkaTemplate);
    }

    @Test
    void applyWebhookUpdate_appliesForwardTransition() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);

        Payment initiated = Payment.builder()
                .id(UUID.randomUUID())
                .orderId(UUID.randomUUID())
                .providerReference("ref-456")
                .status(PaymentStatus.INITIATED)
                .amount(new BigDecimal("50.00"))
                .version(1L)
                .build();

        when(paymentRepository.findByProviderReference("ref-456")).thenReturn(Optional.of(initiated));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));

        Payment result = service.applyWebhookUpdate("ref-456", PaymentStatus.SUCCEEDED);

        assertThat(result.getStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        verify(paymentRepository).save(any(Payment.class));
        // A genuine INITIATED -> SUCCEEDED transition tells order-service to confirm the order.
        verify(kafkaTemplate).send(eq("payment-events"), eq(initiated.getOrderId().toString()), any(PaymentStatusEvent.class));
    }

    private static OrderPlacedEvent placedEvent(UUID orderId, Instant at) {
        return new OrderPlacedEvent(UUID.randomUUID(), orderId, UUID.randomUUID(), new BigDecimal("42.00"), List.of(), at);
    }

    @Test
    void initiate_createsOnePaymentAnchoredToTheOrdersCreatedAt() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);
        UUID orderId = UUID.randomUUID();
        Instant orderCreatedAt = Instant.parse("2026-10-29T10:15:30.123456Z");
        when(paymentRepository.findByOrderId(orderId)).thenReturn(List.of());
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));

        Payment payment = service.initiate(placedEvent(orderId, orderCreatedAt));

        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.INITIATED);
        // payments.order_created_at is half of a foreign key to orders(id, created_at): it must be the
        // order's own timestamp, exactly.
        assertThat(payment.getOrderCreatedAt()).isEqualTo(orderCreatedAt);
        assertThat(payment.getProviderReference()).isNotBlank();
    }

    @Test
    void initiate_forAnOrderThatAlreadyHasAPayment_isIdempotent() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);
        UUID orderId = UUID.randomUUID();
        Payment existing = Payment.builder().id(UUID.randomUUID()).orderId(orderId)
                .status(PaymentStatus.INITIATED).amount(new BigDecimal("42.00")).build();
        when(paymentRepository.findByOrderId(orderId)).thenReturn(List.of(existing));

        // Outbox delivery is at-least-once: the same order event can arrive twice.
        Payment result = service.initiate(placedEvent(orderId, Instant.now()));

        assertThat(result).isSameAs(existing);
        verify(paymentRepository, never()).save(any());
    }

    @Test
    void getPaymentsForOrder_asOwner_returnsPayments() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);
        UUID orderId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        Payment payment = Payment.builder().id(UUID.randomUUID()).orderId(orderId).amount(new BigDecimal("99.00")).build();

        when(paymentRepository.findOrderOwnerId(orderId)).thenReturn(Optional.of(ownerId));
        when(paymentRepository.findByOrderId(orderId)).thenReturn(List.of(payment));

        List<Payment> result = service.getPaymentsForOrder(orderId, ownerId, false);
        assertThat(result).containsExactly(payment);
    }

    @Test
    void getPaymentsForOrder_asAdmin_returnsPaymentsEvenIfNotOwner() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);
        UUID orderId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        Payment payment = Payment.builder().id(UUID.randomUUID()).orderId(orderId).amount(new BigDecimal("99.00")).build();

        when(paymentRepository.findOrderOwnerId(orderId)).thenReturn(Optional.of(ownerId));
        when(paymentRepository.findByOrderId(orderId)).thenReturn(List.of(payment));

        List<Payment> result = service.getPaymentsForOrder(orderId, adminId, true);
        assertThat(result).containsExactly(payment);
    }

    @Test
    void getPaymentsForOrder_asDifferentUser_throwsAccessDenied() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);
        UUID orderId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        UUID attackerId = UUID.randomUUID();

        when(paymentRepository.findOrderOwnerId(orderId)).thenReturn(Optional.of(ownerId));

        assertThatThrownBy(() -> service.getPaymentsForOrder(orderId, attackerId, false))
                .isInstanceOf(PaymentAccessDeniedException.class);
        verify(paymentRepository, never()).findByOrderId(any());
    }

    @Test
    void getPaymentsForOrder_orderNotFound_throwsOrderNotFound() {
        PaymentService service = new PaymentService(paymentRepository, kafkaTemplate);
        UUID orderId = UUID.randomUUID();

        when(paymentRepository.findOrderOwnerId(orderId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getPaymentsForOrder(orderId, UUID.randomUUID(), false))
                .isInstanceOf(OrderNotFoundException.class);
    }
}
