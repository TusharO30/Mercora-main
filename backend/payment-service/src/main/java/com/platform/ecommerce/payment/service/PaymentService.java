package com.platform.ecommerce.payment.service;

import com.platform.ecommerce.payment.entity.Payment;
import com.platform.ecommerce.payment.entity.Payment.PaymentStatus;
import com.platform.ecommerce.payment.event.OrderPlacedEvent;
import com.platform.ecommerce.payment.event.PaymentStatusEvent;
import com.platform.ecommerce.payment.exception.OrderNotFoundException;
import com.platform.ecommerce.payment.exception.PaymentAccessDeniedException;
import com.platform.ecommerce.payment.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.retry.annotation.Backoff;
import org.springframework.retry.annotation.Retryable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Slf4j
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final KafkaTemplate<String, PaymentStatusEvent> paymentEventKafkaTemplate;

    private static final String TOPIC = "payment-events";
    private static final Set<PaymentStatus> TERMINAL = Set.of(PaymentStatus.SUCCEEDED, PaymentStatus.FAILED);

    /**
     * Creates the INITIATED payment record for a newly-placed order. Called
     * from the Kafka listener before the payment gateway call is even
     * attempted, so we have a durable record to reconcile against
     * regardless of what happens next (gateway timeout, consumer crash,
     * etc.) - the offset is only committed after this returns successfully.
     */
    @Transactional
    public Payment initiate(OrderPlacedEvent event) {
        // order-service's outbox delivers at-least-once, so the same order can arrive twice. One order
        // must never get two payments (a double charge in a real gateway): return the existing one.
        List<Payment> existing = paymentRepository.findByOrderId(event.orderId());
        if (!existing.isEmpty()) {
            log.info("Payment for order {} already exists, ignoring duplicate event", event.orderId());
            return existing.get(0);
        }
        Payment payment = Payment.builder()
                .orderId(event.orderId())
                .orderCreatedAt(event.occurredAt())
                .status(PaymentStatus.INITIATED)
                .amount(event.totalAmount())
                // No real gateway is wired up, so there is no external call to receive a reference
                // from. Assigning one locally is what makes the webhook reachable at all:
                // applyWebhookUpdate looks a payment up BY providerReference, and nothing ever set
                // it (linkProviderReference below is never called). A real gateway integration
                // would capture the reference IT returns instead.
                .providerReference(UUID.randomUUID().toString())
                .build();
        return paymentRepository.save(payment);
    }

    /**
     * Applies a webhook-delivered status update. Optimistic-lock retry
     * handles the case where two webhook deliveries for the same payment
     * race (provider retries are common); losing the race simply means
     * retrying against the now-current version rather than corrupting state.
     */
    @Retryable(
            retryFor = ObjectOptimisticLockingFailureException.class,
            maxAttempts = 3,
            backoff = @Backoff(delay = 50, multiplier = 2)
    )
    @Transactional
    public Payment applyWebhookUpdate(String providerReference, PaymentStatus newStatus) {
        Payment payment = paymentRepository.findByProviderReference(providerReference)
                .orElseThrow(() -> new IllegalArgumentException(
                        "No payment found for provider reference " + providerReference));

        if (payment.getStatus() == PaymentStatus.SUCCEEDED && newStatus == PaymentStatus.INITIATED) {
            // Out-of-order/duplicate webhook - never regress a terminal success state.
            log.debug("Ignoring stale webhook update for payment {}: already SUCCEEDED", payment.getId());
            return payment;
        }

        boolean enteringTerminalState = payment.getStatus() != newStatus && TERMINAL.contains(newStatus);
        payment.setStatus(newStatus);
        Payment saved = paymentRepository.save(payment); // @Version bump enforced here

        if (enteringTerminalState) {
            // After commit only: order-service must never see a SUCCEEDED that then rolls back.
            // Its handling is idempotent (guarded PENDING-only transitions), so redelivery is safe.
            UUID orderId = saved.getOrderId();
            runAfterCommit(() -> paymentEventKafkaTemplate.send(TOPIC, orderId.toString(),
                    PaymentStatusEvent.of(orderId, newStatus.name())));
        }
        return saved;
    }

    private static void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    public void linkProviderReference(UUID paymentId, String providerReference) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found: " + paymentId));
        payment.setProviderReference(providerReference);
        paymentRepository.save(payment);
    }

    @Transactional(readOnly = true)
    public List<Payment> getPaymentsForOrder(UUID orderId, UUID callerId, boolean isAdmin) {
        UUID ownerId = paymentRepository.findOrderOwnerId(orderId)
                .orElseThrow(() -> new OrderNotFoundException(orderId));
        if (!isAdmin && (callerId == null || !callerId.equals(ownerId))) {
            throw new PaymentAccessDeniedException("Access denied: caller does not own order " + orderId);
        }
        return paymentRepository.findByOrderId(orderId);
    }
}
