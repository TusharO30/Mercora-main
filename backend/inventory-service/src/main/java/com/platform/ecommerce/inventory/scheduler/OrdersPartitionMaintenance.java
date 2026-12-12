package com.platform.ecommerce.inventory.scheduler;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Keeps monthly partitions of the orders table created AHEAD of time (see V8__orders_partition_maintenance.sql).
 * inventory-service owns the schema, so it owns this job; running on several replicas is safe (the SQL function
 * takes an advisory lock and is idempotent).
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class OrdersPartitionMaintenance {

    private static final int MONTHS_AHEAD = 3;

    private final JdbcTemplate jdbcTemplate;

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        ensure();
    }

    @Scheduled(cron = "${inventory.partitions.cron:0 15 3 * * *}")
    public void daily() {
        ensure();
    }

    private void ensure() {
        try {
            Integer created = jdbcTemplate.queryForObject("select ensure_orders_partitions(?)", Integer.class, MONTHS_AHEAD);
            if (created != null && created > 0) {
                log.info("Created {} new orders partition(s)", created);
            }
        } catch (RuntimeException e) {
            log.error("Orders partition maintenance failed - new orders may land in orders_default: {}", e.toString());
        }
    }
}
