package com.platform.ecommerce.payment.repository;

import com.platform.ecommerce.payment.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {
    List<Payment> findByOrderId(UUID orderId);
    Optional<Payment> findByProviderReference(String providerReference);

    @Query(value = "SELECT user_id FROM orders WHERE id = :orderId LIMIT 1", nativeQuery = true)
    Optional<UUID> findOrderOwnerId(@Param("orderId") UUID orderId);
}
