package com.platform.ecommerce.order.exception;

public class RequestInProgressException extends RuntimeException {
    public RequestInProgressException() {
        super("A request with this Idempotency-Key is already being processed");
    }
}
