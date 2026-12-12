package com.platform.ecommerce.payment.controller;

import com.platform.ecommerce.payment.dto.PaymentDtos.WebhookPayload;
import com.platform.ecommerce.payment.entity.Payment;
import com.platform.ecommerce.payment.repository.PaymentRepository;
import com.platform.ecommerce.payment.service.PaymentService;
import com.platform.ecommerce.payment.service.WebhookSignatureVerifier;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
@Slf4j
public class PaymentController {

    // WebhookPayload has no date/time fields, so a plain ObjectMapper is enough.
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Value("${payment.webhook.secret}")
    private String webhookSecret;

    private final PaymentService paymentService;
    private final PaymentRepository paymentRepository;

    /**
     * Payment gateway webhook. Verifies an HMAC-SHA256 signature over the RAW body (X-Webhook-Signature)
     * before trusting anything in it. The body is read as a string - not bound to a DTO first - because
     * the signature must be computed over the exact bytes the sender signed.
     */
    @PostMapping(value = "/webhook", consumes = "application/json")
    public ResponseEntity<Void> webhook(
            @RequestHeader(value = "X-Webhook-Signature", required = false) String signature,
            @RequestBody String rawBody) {
        if (!WebhookSignatureVerifier.isValid(rawBody, signature, webhookSecret)) {
            log.warn("Rejected webhook call with missing/invalid signature");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        WebhookPayload payload;
        try {
            payload = MAPPER.readValue(rawBody, WebhookPayload.class);
        } catch (JsonProcessingException e) {
            return ResponseEntity.badRequest().build();
        }
        if (payload.providerReference() == null || payload.providerReference().isBlank() || payload.status() == null) {
            return ResponseEntity.badRequest().build();
        }
        paymentService.applyWebhookUpdate(payload.providerReference(), payload.status());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/order/{orderId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<Payment>> getByOrder(@PathVariable UUID orderId, Authentication auth) {
        UUID callerId = auth.getDetails() != null ? UUID.fromString(auth.getDetails().toString()) : null;
        boolean isAdmin = auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        return ResponseEntity.ok(paymentService.getPaymentsForOrder(orderId, callerId, isAdmin));
    }
}
