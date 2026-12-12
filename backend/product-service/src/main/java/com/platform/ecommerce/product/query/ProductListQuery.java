package com.platform.ecommerce.product.query;

import java.math.BigDecimal;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * A validated, normalised catalogue-listing request. Pure Java so bounds/defaults are unit-testable.
 * The endpoint is public, so everything user-supplied is bounded: page size, filter cardinality,
 * query length, and LIKE wildcards.
 */
public record ProductListQuery(
        String q,
        List<String> categories,
        List<String> brands,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        UUID retailerId,
        SortKey sort,
        int page,
        int size) {

    public static final int DEFAULT_SIZE = 12;
    public static final int MAX_SIZE = 100;
    public static final int MAX_PAGE = 10_000;
    public static final int MAX_FILTER_VALUES = 20;
    public static final int MAX_QUERY_LENGTH = 80;
    public static final char LIKE_ESCAPE = '\\';

    public static ProductListQuery of(String q, List<String> categories, List<String> brands,
                                      BigDecimal minPrice, BigDecimal maxPrice, UUID retailerId,
                                      String sort, Integer page, Integer size) {
        BigDecimal lo = nonNegative(minPrice);
        BigDecimal hi = nonNegative(maxPrice);
        if (lo != null && hi != null && lo.compareTo(hi) > 0) {
            BigDecimal tmp = lo;
            lo = hi;
            hi = tmp;
        }
        int p = page == null || page < 0 ? 0 : Math.min(page, MAX_PAGE);
        int s = size == null || size < 1 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
        return new ProductListQuery(cleanQuery(q), cleanList(categories), cleanList(brands),
                lo, hi, retailerId, SortKey.parse(sort), p, s);
    }

    /** {@code %escaped-lowercase-q%} for a LIKE ... ESCAPE '\' predicate, or null when there is no text query. */
    public String likePattern() {
        return q == null ? null : "%" + escapeLike(q.toLowerCase(Locale.ROOT)) + "%";
    }

    /** Escapes LIKE metacharacters so user input is matched literally ("50%" is not "50<anything>"). */
    public static String escapeLike(String s) {
        StringBuilder out = new StringBuilder(s.length() + 4);
        for (char c : s.toCharArray()) {
            if (c == LIKE_ESCAPE || c == '%' || c == '_') out.append(LIKE_ESCAPE);
            out.append(c);
        }
        return out.toString();
    }

    private static String cleanQuery(String q) {
        if (q == null) return null;
        String t = q.trim();
        if (t.isEmpty()) return null;
        return t.length() > MAX_QUERY_LENGTH ? t.substring(0, MAX_QUERY_LENGTH) : t;
    }

    private static List<String> cleanList(List<String> in) {
        if (in == null) return List.of();
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (String v : in) {
            if (v == null) continue;
            String t = v.trim();
            if (!t.isEmpty()) seen.add(t.length() > 100 ? t.substring(0, 100) : t);
            if (seen.size() >= MAX_FILTER_VALUES) break;
        }
        return List.copyOf(seen);
    }

    private static BigDecimal nonNegative(BigDecimal v) {
        return v == null || v.signum() < 0 ? null : v;
    }
}
