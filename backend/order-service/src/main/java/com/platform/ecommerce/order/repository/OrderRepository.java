package com.platform.ecommerce.order.repository;

import com.platform.ecommerce.order.entity.Order;
import com.platform.ecommerce.order.entity.Order.OrderStatus;
import com.platform.ecommerce.order.entity.OrderId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, OrderId> {

    @Query("select o from Order o where o.id = :id")
    Optional<Order> findById(@Param("id") UUID id);

    List<Order> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @Query("select o from Order o where o.status = 'PENDING' and o.createdAt < :cutoff")
    List<Order> findStalePendingOrders(@Param("cutoff") java.time.Instant cutoff);

    /**
     * Guarded status transition. The WHERE re-checks the CURRENT status, so whichever writer gets
     * there first (expiry sweep, customer cancel, payment outcome) wins and the loser's update
     * matches zero rows instead of overwriting a decision already made. Statuses are bound as typed
     * enum parameters (not string literals) so assignment to the enum column is type-safe.
     */
    @Modifying
    @Transactional
    @Query("update Order o set o.status = :to where o.id in :ids and o.status = :from")
    int transition(@Param("ids") List<UUID> ids, @Param("from") OrderStatus from, @Param("to") OrderStatus to);

    default int expireByIds(List<UUID> ids) {
        return transition(ids, OrderStatus.PENDING, OrderStatus.EXPIRED);
    }

    default int confirmById(UUID id) {
        return transition(List.of(id), OrderStatus.PENDING, OrderStatus.CONFIRMED);
    }

    default int cancelById(UUID id) {
        return transition(List.of(id), OrderStatus.PENDING, OrderStatus.CANCELLED);
    }
}
