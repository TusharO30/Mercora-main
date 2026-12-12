package com.platform.ecommerce.product.query;

import com.platform.ecommerce.product.entity.Product;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/** Translates a validated {@link ProductListQuery} into ONE SQL query (no per-row lookups). */
public final class ProductSpecifications {

    private ProductSpecifications() {}

    public static Specification<Product> from(ProductListQuery q) {
        return (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            ps.add(cb.isTrue(root.<Boolean>get("active"))); // first: matches the partial indexes (WHERE is_active)

            String pattern = q.likePattern();
            if (pattern != null) {
                // name/brand/category are trigram-indexed. description is deliberately not searched:
                // an unindexed OR-branch would force a sequential scan.
                ps.add(cb.or(
                        cb.like(cb.lower(root.<String>get("name")), pattern, ProductListQuery.LIKE_ESCAPE),
                        cb.like(cb.lower(root.<String>get("brand")), pattern, ProductListQuery.LIKE_ESCAPE),
                        cb.like(cb.lower(root.<String>get("category")), pattern, ProductListQuery.LIKE_ESCAPE)));
            }
            if (!q.categories().isEmpty()) ps.add(root.<String>get("category").in(q.categories()));
            if (!q.brands().isEmpty()) ps.add(root.<String>get("brand").in(q.brands()));
            if (q.minPrice() != null) ps.add(cb.greaterThanOrEqualTo(root.<BigDecimal>get("price"), q.minPrice()));
            if (q.maxPrice() != null) ps.add(cb.lessThanOrEqualTo(root.<BigDecimal>get("price"), q.maxPrice()));
            if (q.retailerId() != null) ps.add(cb.equal(root.get("retailerId"), q.retailerId()));
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }
}
