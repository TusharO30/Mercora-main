package com.platform.ecommerce.order.service;

import com.platform.ecommerce.order.dto.CartDtos.CartItem;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Sanitises a client-supplied cart before it replaces the stored one. Pure Java. */
public final class CartNormalizer {

    public static final int MAX_LINES = 50;
    public static final int MAX_QTY_PER_LINE = 100;

    private CartNormalizer() {}

    /**
     * Drops null/zero/negative lines, merges duplicate products (summing), clamps each line to
     * MAX_QTY_PER_LINE and the cart to MAX_LINES. The result is what the client SEES in its bag, so
     * replacing the server cart with it is idempotent: retrying the same request never doubles
     * quantities (the old per-item POST /cart/items loop added to the stored cart on every retry).
     */
    public static List<CartItem> normalize(List<CartItem> in) {
        if (in == null) return List.of();
        Map<UUID, Integer> merged = new LinkedHashMap<>();
        for (CartItem item : in) {
            if (item == null || item.productId() == null || item.quantity() < 1) continue;
            merged.merge(item.productId(), item.quantity(), (a, b) -> (int) Math.min((long) a + b, MAX_QTY_PER_LINE));
            if (merged.size() >= MAX_LINES && !merged.containsKey(item.productId())) break;
        }
        return merged.entrySet().stream()
                .limit(MAX_LINES)
                .map(e -> new CartItem(e.getKey(), Math.min(e.getValue(), MAX_QTY_PER_LINE)))
                .toList();
    }
}
