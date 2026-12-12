package com.platform.ecommerce.order.exception;

import java.util.UUID;

public class OrderAccessDeniedException extends RuntimeException {
    public OrderAccessDeniedException(UUID orderId) {
        super("You do not have access to order " + orderId);
    }
}
