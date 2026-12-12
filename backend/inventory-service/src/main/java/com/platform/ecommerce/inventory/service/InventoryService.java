package com.platform.ecommerce.inventory.service;

import com.platform.ecommerce.inventory.dto.BatchHoldRequest;
import com.platform.ecommerce.inventory.dto.BatchHoldResponse;
import com.platform.ecommerce.inventory.dto.HoldRequest;
import com.platform.ecommerce.inventory.dto.HoldResponse;
import com.platform.ecommerce.inventory.dto.ReleaseRequest;
import com.platform.ecommerce.inventory.entity.Inventory;
import com.platform.ecommerce.inventory.event.InventoryUpdateEvent;
import com.platform.ecommerce.inventory.exception.InventoryNotFoundException;
import com.platform.ecommerce.inventory.repository.InventoryRepository;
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
import java.util.UUID;

/**
 * Deadlock-prevention strategy for this service:
 *
 *  1. The Redis Lua scripts (hold_stock / release_hold / bulk_lock) are the
 *     single-threaded, atomic fast path used under contention (flash sales).
 *     They never call out to PostgreSQL inline, so there's no cross-store
 *     lock ordering to worry about there.
 *  2. PostgreSQL writes (retailer stock corrections, durable reconciliation)
 *     use optimistic locking (@Version) instead of row locks, so a slow
 *     writer never blocks others - it just retries on
 *     ObjectOptimisticLockingFailureException.
 *  3. Redis and PostgreSQL are kept in sync *asynchronously* via Kafka
 *     (`inventory-events`), never synchronously inside the hot path. This
 *     removes the classic distributed-deadlock shape where a request holds
 *     a Redis lock while waiting on a DB lock (or vice versa).
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class InventoryService {

    private final InventoryLuaScript luaScript;
    private final InventoryRepository inventoryRepository;
    private final KafkaTemplate<String, InventoryUpdateEvent> kafkaTemplate;
    private final LiveStockService liveStock;
    private final StockChangeNotifier stockChangeNotifier;

    private static final String TOPIC = "inventory-events";

    public HoldResponse holdStock(HoldRequest request) {
        var outcome = luaScript.holdStock(
                request.productId().toString(), request.userId().toString(), request.quantity());

        HoldResponse response = switch (outcome.result()) {
            case SUCCESS -> new HoldResponse(true, "SUCCESS", outcome.stockValue(),
                    "Hold placed for " + request.quantity() + " unit(s), expires in "
                            + InventoryLuaScript.CHECKOUT_HOLD_TTL_SECONDS + "s");
            case ALREADY_HELD -> new HoldResponse(false, "ALREADY_HELD", outcome.stockValue(),
                    "An active hold already exists for this user/product");
            case INSUFFICIENT_STOCK -> new HoldResponse(false, "INSUFFICIENT_STOCK", outcome.stockValue(),
                    "Only " + outcome.stockValue() + " unit(s) available");
        };
        if (response.success()) {
            // Hot path: O(1) in-memory mark; a background flusher emits at most 1 event/product/second.
            stockChangeNotifier.markDirty(request.productId());
        }
        return response;
    }

    /** Atomic hold for a whole cart: one Redis round trip, all lines or none. */
    public BatchHoldResponse holdBatch(BatchHoldRequest request) {
        List<HoldBatchPlan.Line> lines;
        try {
            lines = HoldBatchPlan.normalize(request.items().stream()
                    .map(l -> new HoldBatchPlan.Line(l.productId(), l.quantity())).toList());
        } catch (IllegalArgumentException e) {
            return new BatchHoldResponse(false, "INVALID", null, 0, e.getMessage());
        }

        var outcome = luaScript.holdBatch(request.userId().toString(), request.requestId(), lines);
        UUID failed = outcome.index() >= 1 && outcome.index() <= lines.size() ? lines.get(outcome.index() - 1).productId() : null;

        BatchHoldResponse response = switch (outcome.result()) {
            case ALL_HELD -> new BatchHoldResponse(true, "SUCCESS", null, 0,
                    "Held " + lines.size() + " product(s) for " + InventoryLuaScript.CHECKOUT_HOLD_TTL_SECONDS + "s");
            case REPLAY -> new BatchHoldResponse(true, "REPLAY", null, 0,
                    "This request was already applied; nothing was deducted again");
            case INSUFFICIENT_STOCK -> new BatchHoldResponse(false, "INSUFFICIENT_STOCK", failed, outcome.stockValue(),
                    "Only " + outcome.stockValue() + " unit(s) available for one of the items");
            case ALREADY_HELD -> new BatchHoldResponse(false, "ALREADY_HELD", failed, 0,
                    "An active hold already exists for this user and product");
            case DUPLICATE_LINE -> new BatchHoldResponse(false, "INVALID", failed, 0, "Duplicate product in request");
        };
        if (response.success() && outcome.result() == InventoryLuaScript.BatchResult.ALL_HELD) {
            lines.forEach(l -> stockChangeNotifier.markDirty(l.productId()));
        }
        return response;
    }

    public HoldResponse bulkLock(HoldRequest request) {
        var outcome = luaScript.bulkLock(
                request.productId().toString(), request.userId().toString(), request.quantity());

        return switch (outcome.result()) {
            case SUCCESS -> new HoldResponse(true, "SUCCESS", outcome.stockValue(),
                    "Bulk lock placed, pending admin approval, expires in 2h");
            case ALREADY_HELD -> new HoldResponse(false, "ALREADY_HELD", outcome.stockValue(),
                    "An active bulk lock already exists for this user/product");
            case INSUFFICIENT_STOCK -> new HoldResponse(false, "INSUFFICIENT_STOCK", outcome.stockValue(),
                    "Only " + outcome.stockValue() + " unit(s) available");
        };
    }

    /**
     * Releases a hold. Called by: the order flow on confirm/cancel, and the
     * scheduled expiry sweeper (ReleaseExpiredHoldsScheduler) for holds that
     * simply timed out.
     */
    public void releaseHold(ReleaseRequest request) {
        boolean released = luaScript.releaseHold(
                request.productId().toString(), request.userId().toString(),
                request.quantity(), request.returnStock());

        if (released && request.returnStock()) {
            publishInventoryEvent(request.productId(), "HOLD_EXPIRED");
        } else if (released) {
            // Hold consumed by a confirmed order: the units are gone for good, so record the sale durably.
            commitSale(request.productId(), request.quantity());
            publishInventoryEvent(request.productId(), "ORDER_CONFIRMED");
        } else {
            log.debug("Release no-op: hold for product={} user={} already cleared",
                    request.productId(), request.userId());
        }
    }

    /**
     * Releases a bulk lock following an admin decision. approved=true
     * consumes the lock (stock stays deducted, the bulk order proceeds to
     * fulfillment); approved=false returns the held quantity to live stock.
     */
    public void releaseBulkLock(ReleaseRequest request, boolean approved) {
        boolean released = luaScript.releaseBulkLock(
                request.productId().toString(), request.userId().toString(),
                request.quantity(), !approved);

        if (released) {
            if (approved) {
                commitSale(request.productId(), request.quantity());
            }
            publishInventoryEvent(request.productId(), approved ? "BULK_APPROVED" : "BULK_REJECTED");
        } else {
            log.debug("Bulk release no-op: lock for product={} user={} already cleared",
                    request.productId(), request.userId());
        }
    }

    /**
     * Retailer stock correction flow: PostgreSQL optimistic lock -> Kafka
     * event -> (async) Redis resync -> SSE push, per the "Retailer Update"
     * flow in the spec. Retries a bounded number of times on lock conflicts
     * rather than blocking other writers.
     */
    @Retryable(
            retryFor = ObjectOptimisticLockingFailureException.class,
            maxAttempts = 3,
            backoff = @Backoff(delay = 100, multiplier = 2)
    )
    @Transactional
    public Inventory applyRetailerStockUpdate(UUID productId, int newAvailableStock) {
        Inventory inventory = inventoryRepository.findByProductIdForUpdate(productId)
                .orElseThrow(() -> new InventoryNotFoundException(productId));

        int previous = inventory.getAvailableStock();
        inventory.setAvailableStock(newAvailableStock);
        Inventory saved = inventoryRepository.save(inventory); // @Version bump enforced here

        // Only after the DB commit: never move the live counter for a write that may still roll back.
        // This is the "async Redis resync" step this method's Javadoc always promised and nothing did.
        long delta = (long) newAvailableStock - previous;
        runAfterCommit(() -> {
            liveStock.applyCommittedDelta(productId, delta, newAvailableStock);
            publishInventoryEvent(productId, "RETAILER_UPDATE");
        });
        return saved;
    }

    private void commitSale(UUID productId, int quantity) {
        if (inventoryRepository.commitSale(productId, quantity) == 0) {
            log.warn("commitSale matched no row (missing inventory row or committed stock < {}): product={}",
                    quantity, productId);
        }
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

    private void publishInventoryEvent(UUID productId, String reason) {
        // LIVE stock (Redis), not the committed PostgreSQL number: after a hold the two differ,
        // and shoppers care about what they can actually still buy.
        int stock = liveStock.read(productId).orElse(0);

        InventoryUpdateEvent event = InventoryUpdateEvent.of(productId, stock, reason);
        // keyed by productId so all events for a product land on the same
        // partition and are consumed in order
        kafkaTemplate.send(TOPIC, productId.toString(), event);
    }
}
