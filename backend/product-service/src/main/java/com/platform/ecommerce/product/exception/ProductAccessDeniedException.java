package com.platform.ecommerce.product.exception;

import java.util.UUID;

public class ProductAccessDeniedException extends RuntimeException {
    public ProductAccessDeniedException(UUID id) {
        super("You do not own product " + id);
    }
}
