package com.platform.ecommerce.product.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class ProductDtos {

    public record CreateProductRequest(
            @NotBlank String sku,
            @NotBlank String name,
            String description,
            String category,
            @NotNull @DecimalMin(value = "0.0", inclusive = true) BigDecimal price,
            @Size(max = 100) String brand,
            @DecimalMin(value = "0.0", inclusive = true) BigDecimal mrp
    ) {}

    public record UpdateProductRequest(
            String name,
            String description,
            String category,
            BigDecimal price,
            @Size(max = 100) String brand,
            @DecimalMin(value = "0.0", inclusive = true) BigDecimal mrp
    ) {}

    public record ProductResponse(
            UUID id,
            String sku,
            String name,
            String description,
            String category,
            String brand,
            BigDecimal price,
            BigDecimal mrp,
            UUID retailerId,
            boolean active,
            Instant updatedAt
    ) {}

    /** Stable page envelope (Spring's Page JSON shape is explicitly not a supported contract). */
    public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}

    public record FacetValue(String name, long count) {}

    public record PriceRange(BigDecimal min, BigDecimal max) {}

    /** Filter-sidebar data: which categories/brands exist (with counts) and the price span. */
    public record FacetsResponse(List<FacetValue> categories, List<FacetValue> brands, PriceRange priceRange) {}
}
