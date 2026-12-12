package com.platform.ecommerce.product.query;

import java.util.Locale;

/** Whitelist of sortable orders: a client value maps to an entity property here, never into ORDER BY directly. */
public enum SortKey {
    RECOMMENDED("updatedAt", false),
    NEWEST("createdAt", false),
    PRICE_ASC("price", true),
    PRICE_DESC("price", false);

    private final String property;
    private final boolean ascending;

    SortKey(String property, boolean ascending) {
        this.property = property;
        this.ascending = ascending;
    }

    public String property() { return property; }
    public boolean ascending() { return ascending; }

    /** Unknown / blank values fall back to RECOMMENDED rather than failing the request. */
    public static SortKey parse(String raw) {
        if (raw == null) return RECOMMENDED;
        String v = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_');
        for (SortKey k : values()) {
            if (k.name().equals(v)) return k;
        }
        return RECOMMENDED;
    }
}
