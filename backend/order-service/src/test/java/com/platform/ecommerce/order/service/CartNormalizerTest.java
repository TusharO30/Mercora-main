package com.platform.ecommerce.order.service;

import com.platform.ecommerce.order.dto.CartDtos.CartItem;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CartNormalizerTest {

    private final UUID a = UUID.randomUUID();
    private final UUID b = UUID.randomUUID();

    @Test
    void dropsInvalidLines() {
        List<CartItem> out = CartNormalizer.normalize(Arrays.asList(
                null, new CartItem(null, 2), new CartItem(a, 0), new CartItem(a, -4), new CartItem(b, 3)));
        assertEquals(List.of(new CartItem(b, 3)), out);
    }

    @Test
    void mergesDuplicateProductsAndKeepsFirstSeenOrder() {
        List<CartItem> out = CartNormalizer.normalize(List.of(new CartItem(a, 2), new CartItem(b, 1), new CartItem(a, 3)));
        assertEquals(List.of(new CartItem(a, 5), new CartItem(b, 1)), out);
    }

    @Test
    void clampsQuantityPerLine() {
        assertEquals(CartNormalizer.MAX_QTY_PER_LINE, CartNormalizer.normalize(List.of(new CartItem(a, 5000))).get(0).quantity());
        assertEquals(CartNormalizer.MAX_QTY_PER_LINE,
                CartNormalizer.normalize(List.of(new CartItem(a, 90), new CartItem(a, 90))).get(0).quantity());
    }

    @Test
    void capsNumberOfLines() {
        List<CartItem> many = new ArrayList<>();
        for (int i = 0; i < 500; i++) many.add(new CartItem(UUID.randomUUID(), 1));
        assertEquals(CartNormalizer.MAX_LINES, CartNormalizer.normalize(many).size());
    }

    @Test
    void isIdempotent_normalizingTwiceChangesNothing() {
        List<CartItem> once = CartNormalizer.normalize(List.of(new CartItem(a, 2), new CartItem(a, 3), new CartItem(b, 1)));
        assertEquals(once, CartNormalizer.normalize(once));
    }

    @Test
    void nullInputIsEmpty() {
        assertTrue(CartNormalizer.normalize(null).isEmpty());
    }
}
