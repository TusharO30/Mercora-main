package com.platform.ecommerce.inventory.repository;

import com.platform.ecommerce.inventory.entity.Inventory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InventoryRepository extends JpaRepository<Inventory, UUID> {

    Optional<Inventory> findByProductId(UUID productId);

    List<Inventory> findByProductIdIn(Collection<UUID> productIds);

    /**
     * Durable sale accounting: when a hold is CONSUMED (order confirmed / bulk approved) the units
     * are gone for good, so COMMITTED stock in PostgreSQL drops by that quantity. Without this a
     * Redis restart would re-seed counters from stale PostgreSQL stock and oversell. One atomic
     * UPDATE (no read-modify-write), guarded so it can never go negative.
     */
    @Modifying
    @Transactional
    @Query("update Inventory i set i.availableStock = i.availableStock - :qty, i.version = i.version + 1 "
            + "where i.productId = :productId and i.availableStock >= :qty")
    int commitSale(@Param("productId") UUID productId, @Param("qty") int qty);

    // Optimistic lock is enforced via the @Version column; this explicit
    // read-lock query is used by the retailer-update flow where we want to
    // fail fast with an OptimisticLockException on concurrent writes rather
    // than silently overwriting.
    @Lock(LockModeType.OPTIMISTIC)
    @Query("select i from Inventory i where i.productId = :productId")
    Optional<Inventory> findByProductIdForUpdate(@Param("productId") UUID productId);
}
