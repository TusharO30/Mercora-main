package com.platform.ecommerce.product.controller;

import com.platform.ecommerce.product.dto.ProductDtos.CreateProductRequest;
import com.platform.ecommerce.product.dto.ProductDtos.FacetsResponse;
import com.platform.ecommerce.product.dto.ProductDtos.PageResponse;
import com.platform.ecommerce.product.dto.ProductDtos.ProductResponse;
import com.platform.ecommerce.product.dto.ProductDtos.UpdateProductRequest;
import com.platform.ecommerce.product.query.ProductListQuery;
import com.platform.ecommerce.product.service.ProductService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
public class ProductController {

    /** Public catalogue reads are safe to cache briefly at the browser / CDN edge. */
    private static final CacheControl PUBLIC_SHORT = CacheControl.maxAge(Duration.ofSeconds(15))
            .cachePublic().staleWhileRevalidate(Duration.ofSeconds(30));

    private final ProductService productService;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'RETAILER')")
    public ResponseEntity<ProductResponse> create(Authentication auth,
                                                    @Valid @RequestBody CreateProductRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productService.create(request, callerId(auth)));
    }

    /**
     * Catalogue listing: text search + category/brand/price filters + sort + pagination.
     * {@code category} and {@code brand} may be repeated (?category=A&category=B).
     * {@code retailerId} scopes to one seller's products (retailer dashboard).
     */
    @GetMapping
    public ResponseEntity<PageResponse<ProductResponse>> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) List<String> category,
            @RequestParam(required = false) List<String> brand,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) UUID retailerId,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        ProductListQuery query = ProductListQuery.of(q, category, brand, minPrice, maxPrice, retailerId, sort, page, size);
        return ResponseEntity.ok().cacheControl(PUBLIC_SHORT).body(productService.list(query));
    }

    /** Prices for up to 100 products in one call (checkout). Never cached. */
    @GetMapping("/prices")
    public ResponseEntity<java.util.Map<UUID, BigDecimal>> prices(@RequestParam String ids) {
        List<UUID> parsed = java.util.Arrays.stream(ids.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .limit(100)
                .map(s -> {
                    try {
                        return UUID.fromString(s);
                    } catch (IllegalArgumentException e) {
                        return null;
                    }
                })
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(productService.prices(parsed));
    }

    @GetMapping("/facets")
    public ResponseEntity<FacetsResponse> facets() {
        return ResponseEntity.ok().cacheControl(PUBLIC_SHORT).body(productService.facets());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProductResponse> getById(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(PUBLIC_SHORT).body(productService.getById(id));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'RETAILER')")
    public ResponseEntity<ProductResponse> update(Authentication auth, @PathVariable UUID id,
                                                    @Valid @RequestBody UpdateProductRequest request) {
        return ResponseEntity.ok(productService.update(id, request, callerId(auth), isAdmin(auth)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'RETAILER')")
    public ResponseEntity<Void> deactivate(Authentication auth, @PathVariable UUID id) {
        productService.deactivate(id, callerId(auth), isAdmin(auth));
        return ResponseEntity.noContent().build();
    }

    /** Legacy flat search kept for older clients; prefer {@code GET /api/v1/products}. */
    @GetMapping("/search")
    public ResponseEntity<List<ProductResponse>> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category) {
        return ResponseEntity.ok(productService.search(q, category));
    }

    private static UUID callerId(Authentication auth) {
        return UUID.fromString(String.valueOf(auth.getDetails()));
    }

    private static boolean isAdmin(Authentication auth) {
        return auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
