package com.platform.ecommerce.gateway.filter;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.util.Map;

@RestController
public class FallbackController {

    /**
     * `forward:` preserves the original request method, so a tripped breaker on the retailer's
     * PUT /{id}/stock used to land here as a PUT - but this only accepted GET, so the caller got a
     * bare 405 instead of the intended 503 fallback body.
     */
    @RequestMapping("/fallback/inventory")
    public Mono<ResponseEntity<Map<String, Object>>> inventoryFallback() {
        return Mono.just(ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "error", "Inventory service is temporarily unavailable",
                "message", "Please retry your request shortly"
        )));
    }
}
