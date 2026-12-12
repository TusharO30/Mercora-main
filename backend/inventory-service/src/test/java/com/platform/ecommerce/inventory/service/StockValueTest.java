package com.platform.ecommerce.inventory.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class StockValueTest {

    @Test
    void parsesPlainCounts() {
        assertEquals(12, StockValue.parse("12"));
        assertEquals(12, StockValue.parse(" 12 "));
        assertEquals(0, StockValue.parse("0"));
    }

    @Test
    void negativeLiveStockIsNeverShownToCustomers() {
        assertEquals(0, StockValue.parse("-3"));
    }

    @Test
    void garbageAndMissingFailClosedToZero() {
        assertEquals(0, StockValue.parse(null));
        assertEquals(0, StockValue.parse("abc"));
        assertEquals(0, StockValue.parse(""));
    }

    @Test
    void hugeValuesAreClampedToIntRange() {
        assertEquals(Integer.MAX_VALUE, StockValue.parse("99999999999"));
    }
}
