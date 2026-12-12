package com.platform.ecommerce.order.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class ProductPriceClient {

    private final WebClient productWebClient;

    /**
     * Prices for all cart lines in ONE call (was one call per line). Only ACTIVE products come back;
     * any id missing from the answer is treated as unavailable rather than silently priced.
     */
    public java.util.Map<UUID, BigDecimal> getPrices(java.util.Collection<UUID> productIds) {
        String ids = productIds.stream().map(UUID::toString).collect(java.util.stream.Collectors.joining(","));
        Map<?, ?> body = productWebClient.get()
                .uri(b -> b.path("/api/v1/products/prices").queryParam("ids", ids).build())
                .retrieve()
                .bodyToMono(Map.class)
                .block(java.time.Duration.ofSeconds(3));
        java.util.Map<UUID, BigDecimal> out = new java.util.HashMap<>();
        if (body != null) {
            body.forEach((k, v) -> out.put(UUID.fromString(String.valueOf(k)), new BigDecimal(String.valueOf(v))));
        }
        for (UUID id : productIds) {
            if (!out.containsKey(id)) {
                throw new IllegalStateException("Product " + id + " is no longer available");
            }
        }
        return out;
    }

    public BigDecimal getPrice(UUID productId) {
        Map<?, ?> product = productWebClient.get()
                .uri("/api/v1/products/{id}", productId)
                .retrieve()
                .bodyToMono(Map.class)
                .block(java.time.Duration.ofSeconds(3));

        if (product == null || product.get("price") == null) {
            throw new IllegalStateException("Could not resolve price for product " + productId);
        }
        return new BigDecimal(String.valueOf(product.get("price")));
    }
}
