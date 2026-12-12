package com.platform.ecommerce.inventory.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Normalises a batch-hold request before it reaches Redis. Pure Java, unit-tested. */
public final class HoldBatchPlan {

    public static final int MAX_LINES = 50;
    public static final int MAX_QTY_PER_LINE = 100;

    public record Line(UUID productId, int quantity) {}

    private HoldBatchPlan() {}

    /**
     * Merges duplicate products (a hold key is per user+product, so two lines for the same product
     * would otherwise collide) and clamps quantities. Order of first appearance is preserved because
     * the Lua script reports a failure by line index.
     *
     * @throws IllegalArgumentException if empty, over MAX_LINES distinct products, or any quantity < 1
     */
    public static List<Line> normalize(List<Line> lines) {
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("A hold request needs at least one item");
        }
        Map<UUID, Integer> merged = new LinkedHashMap<>();
        for (Line l : lines) {
            if (l == null || l.productId() == null || l.quantity() < 1) {
                throw new IllegalArgumentException("Every item needs a product and a quantity of at least 1");
            }
            merged.merge(l.productId(), l.quantity(), (a, b) -> (int) Math.min((long) a + b, MAX_QTY_PER_LINE));
        }
        if (merged.size() > MAX_LINES) {
            throw new IllegalArgumentException("At most " + MAX_LINES + " distinct products per hold");
        }
        return merged.entrySet().stream()
                .map(e -> new Line(e.getKey(), Math.min(e.getValue(), MAX_QTY_PER_LINE)))
                .toList();
    }
}
