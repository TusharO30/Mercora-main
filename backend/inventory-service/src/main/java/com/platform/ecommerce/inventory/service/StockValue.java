package com.platform.ecommerce.inventory.service;

/** Parsing/clamping of the raw string stored under {@code stock:product:{id}}. Pure Java. */
public final class StockValue {

    private StockValue() {}

    /**
     * Redis holds the live, sellable count. It can transiently go negative (a retailer lowers
     * committed stock below the units currently held by shoppers) and must never be shown as
     * "-3 left": clamp to [0, Integer.MAX_VALUE]. Garbage counts as 0 (fail closed).
     */
    public static int parse(Object raw) {
        if (raw == null) return 0;
        try {
            long v = Long.parseLong(String.valueOf(raw).trim());
            return (int) Math.max(0L, Math.min(v, Integer.MAX_VALUE));
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
