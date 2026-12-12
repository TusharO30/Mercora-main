package com.platform.ecommerce.order.repository;

import com.platform.ecommerce.order.entity.OutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, UUID> {

    /**
     * Locks the next unsent rows. SKIP LOCKED lets several order-service replicas run the relay at
     * once without blocking each other or publishing the same row twice. Rows that failed
     * permanently (attempts >= max) are left in place for an operator and excluded here.
     */
    @Query(value = "select * from outbox_events where sent_at is null and attempts < :maxAttempts "
            + "order by created_at limit :batch for update skip locked", nativeQuery = true)
    List<OutboxEvent> lockNextBatch(@Param("batch") int batch, @Param("maxAttempts") int maxAttempts);

    @Query("select count(e) from OutboxEvent e where e.sentAt is null")
    long countPending();

    @Modifying
    @Transactional
    @Query("delete from OutboxEvent e where e.sentAt is not null and e.sentAt < :cutoff")
    int deleteSentBefore(@Param("cutoff") Instant cutoff);
}
