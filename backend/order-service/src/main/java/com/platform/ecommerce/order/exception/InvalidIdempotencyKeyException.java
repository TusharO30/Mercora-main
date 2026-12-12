package com.platform.ecommerce.order.exception;

public class InvalidIdempotencyKeyException extends RuntimeException {
    public InvalidIdempotencyKeyException() {
        super("Idempotency-Key must be 8-64 characters: letters, digits, '-' or '_'");
    }
}
