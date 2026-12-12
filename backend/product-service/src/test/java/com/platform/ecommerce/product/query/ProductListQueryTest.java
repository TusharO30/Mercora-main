package com.platform.ecommerce.product.query;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;

class ProductListQueryTest {

    private static ProductListQuery of(String q, List<String> cats, BigDecimal min, BigDecimal max,
                                       String sort, Integer page, Integer size) {
        return ProductListQuery.of(q, cats, null, min, max, null, sort, page, size);
    }

    @Test
    void defaults_whenEverythingIsNull() {
        var q = of(null, null, null, null, null, null, null);
        assertNull(q.q());
        assertTrue(q.categories().isEmpty());
        assertEquals(SortKey.RECOMMENDED, q.sort());
        assertEquals(0, q.page());
        assertEquals(ProductListQuery.DEFAULT_SIZE, q.size());
    }

    @Test
    void pageSize_isBoundedSoAPublicEndpointCannotBeAskedForEverything() {
        assertEquals(ProductListQuery.MAX_SIZE, of(null, null, null, null, null, 0, 1_000_000).size());
        assertEquals(ProductListQuery.DEFAULT_SIZE, of(null, null, null, null, null, 0, 0).size());
        assertEquals(ProductListQuery.DEFAULT_SIZE, of(null, null, null, null, null, 0, -5).size());
        assertEquals(0, of(null, null, null, null, null, -3, null).page());
        assertEquals(ProductListQuery.MAX_PAGE, of(null, null, null, null, null, Integer.MAX_VALUE, null).page());
    }

    @Test
    void unknownSort_fallsBackInsteadOfReachingTheDatabase() {
        assertEquals(SortKey.RECOMMENDED, SortKey.parse("name; DROP TABLE products"));
        assertEquals(SortKey.PRICE_ASC, SortKey.parse("price_asc"));
        assertEquals(SortKey.PRICE_DESC, SortKey.parse("PRICE-DESC"));
        assertEquals(SortKey.NEWEST, SortKey.parse(" newest "));
        assertEquals("price", SortKey.PRICE_ASC.property());
        assertTrue(SortKey.PRICE_ASC.ascending());
        assertFalse(SortKey.PRICE_DESC.ascending());
    }

    @Test
    void invertedPriceRange_isSwapped_andNegativesAreDropped() {
        var q = of(null, null, new BigDecimal("200"), new BigDecimal("50"), null, null, null);
        assertEquals(new BigDecimal("50"), q.minPrice());
        assertEquals(new BigDecimal("200"), q.maxPrice());

        var neg = of(null, null, new BigDecimal("-1"), new BigDecimal("10"), null, null, null);
        assertNull(neg.minPrice());
        assertEquals(new BigDecimal("10"), neg.maxPrice());
    }

    @Test
    void filterLists_areTrimmedDedupedAndCapped() {
        var q = of(null, Arrays.asList(" Apparel ", "Apparel", "", null, "Footwear"), null, null, null, null, null);
        assertEquals(List.of("Apparel", "Footwear"), q.categories());

        List<String> many = IntStream.range(0, 100).mapToObj(i -> "c" + i).toList();
        assertEquals(ProductListQuery.MAX_FILTER_VALUES, of(null, many, null, null, null, null, null).categories().size());
    }

    @Test
    void searchText_isTrimmedAndLengthCapped_blankBecomesNull() {
        assertNull(of("   ", null, null, null, null, null, null).q());
        assertEquals("jacket", of("  jacket ", null, null, null, null, null, null).q());
        assertEquals(ProductListQuery.MAX_QUERY_LENGTH, of("x".repeat(500), null, null, null, null, null, null).q().length());
    }

    @Test
    void likePattern_escapesWildcards_soUserInputIsMatchedLiterally() {
        assertEquals("%50\\% off%", of("50% OFF", null, null, null, null, null, null).likePattern());
        assertEquals("%a\\_b%", of("a_b", null, null, null, null, null, null).likePattern());
        assertEquals("%c:\\\\dir%", of("C:\\dir", null, null, null, null, null, null).likePattern());
        assertNull(of(null, null, null, null, null, null, null).likePattern());
    }

    @Test
    void lists_areImmutable() {
        var q = of(null, List.of("A"), null, null, null, null, null);
        assertThrows(UnsupportedOperationException.class, () -> q.categories().add("B"));
    }
}
