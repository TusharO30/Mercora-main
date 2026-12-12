package com.platform.ecommerce.inventory.service;

import com.platform.ecommerce.inventory.event.InventoryUpdateEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Iterator;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Tells shoppers' live stock indicators that a product's stock changed, WITHOUT putting a Kafka send
 * on the hold hot path. A flash sale can place thousands of holds per second on one product; one
 * event per hold would flood Kafka and every SSE connection. The hot path only marks the product
 * dirty (a lock-free set add); this flusher emits at most ONE event per dirty product per interval,
 * carrying the then-current live count. Events are absolute values, so dropping intermediates loses nothing.
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class StockChangeNotifier {

    private static final String TOPIC = "inventory-events";

    private final Set<UUID> dirty = ConcurrentHashMap.newKeySet();
    private final LiveStockService liveStock;
    private final KafkaTemplate<String, InventoryUpdateEvent> kafkaTemplate;

    public void markDirty(UUID productId) {
        dirty.add(productId);
    }

    @Scheduled(fixedDelayString = "${inventory.events.flush-interval-ms:1000}")
    public void flush() {
        Iterator<UUID> it = dirty.iterator();
        while (it.hasNext()) {
            UUID productId = it.next();
            it.remove(); // removed BEFORE reading: a change racing with us re-marks and goes out next tick
            try {
                liveStock.read(productId).ifPresent(stock ->
                        kafkaTemplate.send(TOPIC, productId.toString(), InventoryUpdateEvent.of(productId, stock, "STOCK_CHANGED")));
            } catch (RuntimeException e) {
                dirty.add(productId);
                log.warn("Stock event flush failed for {} (will retry): {}", productId, e.toString());
                return;
            }
        }
    }
}
