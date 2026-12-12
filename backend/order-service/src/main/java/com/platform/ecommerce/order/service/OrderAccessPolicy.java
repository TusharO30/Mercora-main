package com.platform.ecommerce.order.service;

import java.util.UUID;

/**
 * Who may view or cancel an order. Previously GET /orders/{id} and POST /orders/{id}/cancel took
 * no ownership check at all: any authenticated user could read or cancel any other user's order
 * given its id. Pure logic, unit-tested in isolation.
 */
public final class OrderAccessPolicy {

    private OrderAccessPolicy() {}

    public static boolean canView(UUID orderOwner, UUID caller, boolean admin) {
        return admin || (orderOwner != null && orderOwner.equals(caller));
    }

    /** Same rule today, but a separate method: view and cancel are different permissions. */
    public static boolean canCancel(UUID orderOwner, UUID caller, boolean admin) {
        return canView(orderOwner, caller, admin);
    }
}
