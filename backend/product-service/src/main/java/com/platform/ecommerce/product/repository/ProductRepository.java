package com.platform.ecommerce.product.repository;

import com.platform.ecommerce.product.entity.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductRepository extends JpaRepository<Product, UUID>, JpaSpecificationExecutor<Product> {
    Optional<Product> findBySku(String sku);
    List<Product> findByRetailerId(UUID retailerId);
    List<Product> findByCategoryAndActiveTrue(String category);
    Page<Product> findAllByActiveTrue(Pageable pageable);

    @Query("select p.category as label, count(p) as total from Product p "
            + "where p.active = true and p.category is not null "
            + "group by p.category order by count(p) desc, p.category asc")
    List<FacetRow> categoryFacets();

    @Query("select p.brand as label, count(p) as total from Product p "
            + "where p.active = true and p.brand is not null "
            + "group by p.brand order by count(p) desc, p.brand asc")
    List<FacetRow> brandFacets();

    @Query("select min(p.price) as minPrice, max(p.price) as maxPrice from Product p where p.active = true")
    PriceRangeRow priceRange();

    interface FacetRow {
        String getLabel();
        Long getTotal();
    }

    interface PriceRangeRow {
        BigDecimal getMinPrice();
        BigDecimal getMaxPrice();
    }
}
