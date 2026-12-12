package com.platform.ecommerce.inventory.service;

import com.platform.ecommerce.inventory.entity.Inventory;
import com.platform.ecommerce.inventory.repository.InventoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import java.util.UUID;

/**
 * Owns the relationship between the two stock stores:
 *
 *   PostgreSQL inventory.available_stock = COMMITTED stock (retailer-set quantity minus confirmed sales)
 *   Redis      stock:product:{id}        = LIVE sellable stock = committed stock - units currently held
 *
 * Before this class existed NOTHING wrote the Redis key, so on a fresh deploy every hold returned
 * INSUFFICIENT_STOCK, and a retailer's stock update never reached the hot path. SETNX
 * (setIfAbsent) is used everywhere a counter is seeded, so replicas racing at startup - or a
 * reconcile pass while shoppers are holding stock - can never overwrite a live counter.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class LiveStockService {

    private static final String STOCK_KEY_PREFIX = "stock:product:";
    private static final int SEED_BATCH = 500;

    private final RedisTemplate<String, Object> redisTemplate;
    private final InventoryRepository inventoryRepository;

    public static String stockKey(UUID productId) {
        return stockKey(productId.toString());
    }

    public static String stockKey(String productId) {
        return STOCK_KEY_PREFIX + "{" + productId + "}";
    }

    /** Seed every product's live counter once the app is up. Non-fatal: reconcile() retries. */
    @EventListener(ApplicationReadyEvent.class)
    public void warmUpOnStartup() {
        try {
            log.info("Stock warm-up: seeded {} missing Redis counter(s) from PostgreSQL", seedMissing());
        } catch (RuntimeException e) {
            log.warn("Stock warm-up failed (will retry on the reconcile schedule): {}", e.toString());
        }
    }

    /** Heals counters lost to a Redis restart/eviction and picks up products created after startup. */
    @Scheduled(fixedDelayString = "${inventory.stock-sync.interval-ms:60000}",
            initialDelayString = "${inventory.stock-sync.interval-ms:60000}")
    public void reconcile() {
        try {
            int seeded = seedMissing();
            if (seeded > 0) {
                log.info("Stock reconcile: re-seeded {} missing Redis counter(s)", seeded);
            }
        } catch (RuntimeException e) {
            log.warn("Stock reconcile failed: {}", e.toString());
        }
    }

    /** @return number of counters created */
    public int seedMissing() {
        int seeded = 0;
        Pageable pageable = PageRequest.of(0, SEED_BATCH, Sort.by("id"));
        Page<Inventory> page;
        do {
            page = inventoryRepository.findAll(pageable);
            List<Inventory> rows = page.getContent();
            if (!rows.isEmpty()) {
                List<Object> existing = redisTemplate.opsForValue()
                        .multiGet(rows.stream().map(r -> stockKey(r.getProductId())).toList());
                for (int i = 0; i < rows.size(); i++) {
                    boolean missing = existing == null || existing.get(i) == null;
                    if (missing && seedIfAbsent(rows.get(i).getProductId(), rows.get(i).getAvailableStock())) {
                        seeded++;
                    }
                }
            }
            pageable = page.nextPageable();
        } while (page.hasNext());
        return seeded;
    }

    /** Live stock for one product; falls back to (and heals from) PostgreSQL on a Redis miss. */
    public OptionalInt read(UUID productId) {
        Object raw = redisTemplate.opsForValue().get(stockKey(productId));
        if (raw != null) {
            return OptionalInt.of(StockValue.parse(raw));
        }
        return inventoryRepository.findByProductId(productId)
                .map(inv -> {
                    seedIfAbsent(productId, inv.getAvailableStock());
                    return OptionalInt.of(inv.getAvailableStock());
                })
                .orElse(OptionalInt.empty());
    }

    /** Live stock for many products in ONE Redis round trip (MGET) + at most one DB query for misses. */
    public Map<UUID, Integer> readAll(Collection<UUID> productIds) {
        List<UUID> ids = new ArrayList<>(new LinkedHashSet<>(productIds));
        Map<UUID, Integer> out = new LinkedHashMap<>();
        if (ids.isEmpty()) {
            return out;
        }
        List<Object> values = redisTemplate.opsForValue().multiGet(ids.stream().map(LiveStockService::stockKey).toList());
        List<UUID> missing = new ArrayList<>();
        for (int i = 0; i < ids.size(); i++) {
            Object v = values == null ? null : values.get(i);
            if (v != null) {
                out.put(ids.get(i), StockValue.parse(v));
            } else {
                missing.add(ids.get(i));
            }
        }
        if (!missing.isEmpty()) {
            for (Inventory inv : inventoryRepository.findByProductIdIn(missing)) {
                out.put(inv.getProductId(), inv.getAvailableStock());
                seedIfAbsent(inv.getProductId(), inv.getAvailableStock());
            }
        }
        return out;
    }

    /**
     * A retailer changed COMMITTED stock by {@code delta}. Applying the delta (INCRBY) instead of
     * SET-ing the new value preserves the units shoppers currently hold: live = committed - holds.
     */
    public void applyCommittedDelta(UUID productId, long delta, int newCommitted) {
        String key = stockKey(productId);
        if (Boolean.TRUE.equals(redisTemplate.hasKey(key))) {
            if (delta != 0) {
                redisTemplate.opsForValue().increment(key, delta);
            }
        } else {
            seedIfAbsent(productId, newCommitted);
        }
    }

    private boolean seedIfAbsent(UUID productId, int stock) {
        return Boolean.TRUE.equals(redisTemplate.opsForValue().setIfAbsent(stockKey(productId), String.valueOf(stock)));
    }
}
