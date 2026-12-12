package com.platform.ecommerce.order.service;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class OrderAccessPolicyTest {

    private final UUID owner = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();

    @Test
    void owner_canViewAndCancelTheirOwnOrder() {
        assertTrue(OrderAccessPolicy.canView(owner, owner, false));
        assertTrue(OrderAccessPolicy.canCancel(owner, owner, false));
    }

    @Test
    void anotherUser_cannotViewOrCancel() {
        assertFalse(OrderAccessPolicy.canView(owner, other, false));
        assertFalse(OrderAccessPolicy.canCancel(owner, other, false));
    }

    @Test
    void admin_canViewAndCancelAnyOrder() {
        assertTrue(OrderAccessPolicy.canView(owner, other, true));
        assertTrue(OrderAccessPolicy.canCancel(owner, other, true));
    }

    @Test
    void nullOwner_isNotViewableByANonAdmin() {
        assertFalse(OrderAccessPolicy.canView(null, other, false));
        assertTrue(OrderAccessPolicy.canView(null, other, true));
    }
}
