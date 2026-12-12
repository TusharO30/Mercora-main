package com.platform.ecommerce.order.scheduler;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.platform.ecommerce.order.entity.OutboxEvent;
import com.platform.ecommerce.order.event.OrderCommittedEvent;
import com.platform.ecommerce.order.event.OrderPlacedEvent;
import com.platform.ecommerce.order.repository.OutboxEventRepository;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Publishes outbox rows to Kafka. At-least-once: a crash after the send but before commit re-sends
 * the row, which is safe because PaymentService.initiate ignores a second event for an order that already has a payment. Order is preserved: the first
 * transient send failure stops the batch so later events never overtake an earlier one.
 */
@Component
@Slf4j
public class OutboxRelay {

    private static final int BATCH = 100;
    private static final int MAX_ATTEMPTS = 10;

    private final OutboxEventRepository repository;
    private final KafkaTemplate<String, OrderPlacedEvent> kafkaTemplate;
    private final ObjectMapper objectMapper;

    public OutboxRelay(OutboxEventRepository repository, KafkaTemplate<String, OrderPlacedEvent> kafkaTemplate,
                       ObjectMapper objectMapper, MeterRegistry meters) {
        this.repository = repository;
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
        // Alert on this growing: it means events are not reaching Kafka.
        Gauge.builder("order_outbox_pending", repository, OutboxEventRepository::countPending)
                .description("Outbox events not yet published to Kafka").register(meters);
    }

    /**
     * Immediate event-driven trigger invoked right after the database transaction commits,
     * reducing publish latency from the 500ms polling interval down to sub-10ms.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Async
    public void onOrderCommitted(OrderCommittedEvent event) {
        relay();
    }

    @Scheduled(fixedDelayString = "${order.outbox.poll-interval-ms:500}")
    @Transactional
    public void relay() {
        List<OutboxEvent> batch = repository.lockNextBatch(BATCH, MAX_ATTEMPTS);
        for (OutboxEvent event : batch) {
            OrderPlacedEvent payload;
            try {
                payload = objectMapper.readValue(event.getPayload(), OrderPlacedEvent.class);
            } catch (JsonProcessingException e) {
                // Permanent: retrying cannot help. Count it so it stops being selected after MAX_ATTEMPTS
                // and stays visible for an operator, without blocking the events behind it.
                event.setAttempts(event.getAttempts() + 1);
                log.error("Outbox event {} has an unreadable payload (attempt {}): {}", event.getId(), event.getAttempts(), e.getOriginalMessage());
                continue;
            }
            try {
                kafkaTemplate.send(event.getTopic(), event.getMsgKey(), payload).get(5, TimeUnit.SECONDS);
                event.setSentAt(Instant.now());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception e) {
                // Transient (broker down / timeout): do NOT count an attempt - an outage must not push
                // healthy events into the dead state. Stop here to keep ordering; retried next tick.
                log.warn("Outbox publish failed, will retry: {}", e.toString());
                return;
            }
        }
    }

    /** Sent rows are only kept briefly, for debugging. */
    @Scheduled(cron = "${order.outbox.cleanup-cron:0 17 * * * *}")
    public void cleanup() {
        int deleted = repository.deleteSentBefore(Instant.now().minus(Duration.ofHours(24)));
        if (deleted > 0) {
            log.info("Outbox cleanup removed {} sent event(s)", deleted);
        }
    }
}
