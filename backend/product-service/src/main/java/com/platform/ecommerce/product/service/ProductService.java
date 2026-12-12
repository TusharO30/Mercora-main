package com.platform.ecommerce.product.service;

import com.platform.ecommerce.product.dto.ProductDtos.CreateProductRequest;
import com.platform.ecommerce.product.dto.ProductDtos.FacetValue;
import com.platform.ecommerce.product.dto.ProductDtos.FacetsResponse;
import com.platform.ecommerce.product.dto.ProductDtos.PageResponse;
import com.platform.ecommerce.product.dto.ProductDtos.PriceRange;
import com.platform.ecommerce.product.dto.ProductDtos.ProductResponse;
import com.platform.ecommerce.product.dto.ProductDtos.UpdateProductRequest;
import com.platform.ecommerce.product.entity.Product;
import com.platform.ecommerce.product.entity.ProductDocument;
import com.platform.ecommerce.product.exception.DuplicateSkuException;
import com.platform.ecommerce.product.exception.ProductAccessDeniedException;
import com.platform.ecommerce.product.exception.ProductNotFoundException;
import com.platform.ecommerce.product.query.ProductListQuery;
import com.platform.ecommerce.product.query.ProductSpecifications;
import com.platform.ecommerce.product.repository.ProductRepository;
import com.platform.ecommerce.product.repository.ProductRepository.PriceRangeRow;
import com.platform.ecommerce.product.repository.ProductSearchRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Service
@Slf4j
@RequiredArgsConstructor
public class ProductService {

    private static final long FACETS_TTL_NANOS = TimeUnit.SECONDS.toNanos(60);

    private final ProductRepository productRepository;
    /**
     * Elasticsearch is an OPTIONAL secondary index (SEARCH_ES_ENABLED). Reads are served from
     * PostgreSQL; when the repository bean is absent, index sync is simply skipped.
     */
    private final ObjectProvider<ProductSearchRepository> searchRepositoryProvider;

    /** Per-instance, 60s: facets are a cheap group-by but are hit on every storefront page. */
    private volatile CachedFacets facetsCache;

    private record CachedFacets(FacetsResponse value, long expiresAtNanos) {}

    @Transactional
    public ProductResponse create(CreateProductRequest request, UUID retailerId) {
        if (productRepository.findBySku(request.sku()).isPresent()) {
            throw new DuplicateSkuException(request.sku());
        }

        Product product = Product.builder()
                .sku(request.sku())
                .name(request.name())
                .description(request.description())
                .category(request.category())
                .brand(request.brand())
                .price(request.price())
                .mrp(request.mrp())
                .retailerId(retailerId)
                .active(true)
                .build();

        Product saved = productRepository.save(product);
        syncToSearchIndex(saved);
        facetsCache = null;
        return toResponse(saved);
    }

    /** cache:product:{id}, 5-minute TTL (see RedisConfig). */
    @Cacheable(value = "products", key = "#id")
    public ProductResponse getById(UUID id) {
        // A deactivated product must look deleted to shoppers (the storefront treats 404 as "gone").
        Product product = productRepository.findById(id)
                .filter(Product::isActive)
                .orElseThrow(() -> new ProductNotFoundException(id));
        return toResponse(product);
    }

    @Transactional
    @CacheEvict(value = "products", key = "#id")
    public ProductResponse update(UUID id, UpdateProductRequest request, UUID callerId, boolean admin) {
        Product product = productRepository.findById(id).orElseThrow(() -> new ProductNotFoundException(id));
        if (!ProductAccessPolicy.canModify(product.getRetailerId(), callerId, admin)) {
            throw new ProductAccessDeniedException(id);
        }

        if (request.name() != null) product.setName(request.name());
        if (request.description() != null) product.setDescription(request.description());
        if (request.category() != null) product.setCategory(request.category());
        if (request.price() != null) product.setPrice(request.price());
        if (request.brand() != null) product.setBrand(request.brand());
        if (request.mrp() != null) product.setMrp(request.mrp());

        Product saved = productRepository.save(product);
        syncToSearchIndex(saved);
        facetsCache = null;
        return toResponse(saved);
    }

    @Transactional
    @CacheEvict(value = "products", key = "#id")
    public void deactivate(UUID id, UUID callerId, boolean admin) {
        Product product = productRepository.findById(id).orElseThrow(() -> new ProductNotFoundException(id));
        if (!ProductAccessPolicy.canModify(product.getRetailerId(), callerId, admin)) {
            throw new ProductAccessDeniedException(id);
        }
        product.setActive(false);
        productRepository.save(product);
        syncToSearchIndex(product);
        facetsCache = null;
    }

    /**
     * Filtered, sorted, paginated listing in ONE query (+ one count). Replaces the previous
     * Elasticsearch-then-findById-per-hit loop (N+1) and its Or/And precedence bug, which made
     * inactive products match by name.
     */
    @Transactional(readOnly = true)
    public PageResponse<ProductResponse> list(ProductListQuery q) {
        Sort sort = Sort.by(q.sort().ascending() ? Sort.Order.asc(q.sort().property()) : Sort.Order.desc(q.sort().property()))
                // Tie-breaker: without it, rows with equal sort keys can repeat or vanish across pages.
                .and(Sort.by(Sort.Order.asc("id")));
        Page<Product> page = productRepository.findAll(ProductSpecifications.from(q), PageRequest.of(q.page(), q.size(), sort));
        return new PageResponse<>(page.getContent().stream().map(this::toResponse).toList(),
                page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
    }

    /**
     * Current selling price for each ACTIVE product among {@code ids}, in one query. Used by
     * order-service at checkout (one call for the whole cart instead of one per line). Deliberately
     * uncached: a price shown on an order must be the price at the moment it is placed.
     * Inactive or unknown ids are simply absent - the caller treats absence as "unavailable".
     */
    @Transactional(readOnly = true)
    public java.util.Map<UUID, BigDecimal> prices(java.util.Collection<UUID> ids) {
        java.util.Map<UUID, BigDecimal> out = new java.util.LinkedHashMap<>();
        for (Product p : productRepository.findAllById(ids)) {
            if (p.isActive()) {
                out.put(p.getId(), p.getPrice());
            }
        }
        return out;
    }

    @Transactional(readOnly = true)
    public FacetsResponse facets() {
        CachedFacets cached = facetsCache;
        long now = System.nanoTime();
        if (cached != null && now - cached.expiresAtNanos() < 0) {
            return cached.value();
        }
        PriceRangeRow range = productRepository.priceRange();
        FacetsResponse fresh = new FacetsResponse(
                productRepository.categoryFacets().stream().map(r -> new FacetValue(r.getLabel(), r.getTotal())).toList(),
                productRepository.brandFacets().stream().map(r -> new FacetValue(r.getLabel(), r.getTotal())).toList(),
                new PriceRange(
                        range == null || range.getMinPrice() == null ? BigDecimal.ZERO : range.getMinPrice(),
                        range == null || range.getMaxPrice() == null ? BigDecimal.ZERO : range.getMaxPrice()));
        facetsCache = new CachedFacets(fresh, now + FACETS_TTL_NANOS);
        return fresh;
    }

    /** Legacy flat search kept for older clients: first 100 matches. Prefer {@link #list}. */
    public List<ProductResponse> search(String query, String category) {
        return list(ProductListQuery.of(query, category == null ? null : List.of(category),
                null, null, null, null, null, 0, 100)).content();
    }

    private void syncToSearchIndex(Product product) {
        ProductSearchRepository searchRepository = searchRepositoryProvider.getIfAvailable();
        if (searchRepository == null) {
            return; // Elasticsearch disabled: PostgreSQL alone serves all reads.
        }
        try {
            searchRepository.save(ProductDocument.builder()
                    .id(product.getId().toString())
                    .name(product.getName())
                    .description(product.getDescription())
                    .category(product.getCategory())
                    .brand(product.getBrand())
                    .price(product.getPrice())
                    .active(product.isActive())
                    .build());
        } catch (Exception e) {
            // Search index sync failures shouldn't fail the write path to
            // PostgreSQL (the source of truth) - log and let a periodic
            // reindex job (not shown) reconcile.
            log.warn("Failed to sync product {} to search index: {}", product.getId(), e.getMessage());
        }
    }

    private ProductResponse toResponse(Product p) {
        return new ProductResponse(p.getId(), p.getSku(), p.getName(), p.getDescription(),
                p.getCategory(), p.getBrand(), p.getPrice(), p.getMrp(), p.getRetailerId(),
                p.isActive(), p.getUpdatedAt());
    }
}
