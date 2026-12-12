package com.platform.ecommerce.product.service;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProductAccessPolicyTest {

    private final UUID owner = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();

    @Test
    void owner_canModifyTheirOwnProduct() {
        assertTrue(ProductAccessPolicy.canModify(owner, owner, false));
    }

    @Test
    void anotherRetailer_cannotModify() {
        assertFalse(ProductAccessPolicy.canModify(owner, other, false));
    }

    @Test
    void admin_canModifyAnything_evenLegacyUnownedRows() {
        assertTrue(ProductAccessPolicy.canModify(owner, other, true));
        assertTrue(ProductAccessPolicy.canModify(null, other, true));
    }

    @Test
    void unownedProduct_isNotEditableByRetailers() {
        assertFalse(ProductAccessPolicy.canModify(null, other, false));
        assertFalse(ProductAccessPolicy.canModify(null, null, false));
    }
}
