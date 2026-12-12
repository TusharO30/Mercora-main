package com.platform.ecommerce.order.client;

import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * Client for evaluating order risk against the FastAPI AI Service.
 * Protected with Resilience4j circuit breaking; if the AI service is slow or down,
 * it falls back gracefully to APPROVE so genuine checkout traffic is never blocked.
 */
@Component
public class AiServiceClient {

    private static final Logger log = LoggerFactory.getLogger(AiServiceClient.class);

    private final WebClient aiWebClient;

    public AiServiceClient(WebClient aiWebClient) {
        this.aiWebClient = aiWebClient;
    }

    public record FraudCheckRequest(
            String order_id,
            String user_id,
            double amount,
            int item_count,
            int account_age_days,
            int orders_last_24h
    ) {}

    public record FraudCheckResponse(
            String order_id,
            double risk_score,
            String risk_level,
            List<String> signals,
            String recommendation
    ) {}

    @CircuitBreaker(name = "aiService", fallbackMethod = "checkFraudFallback")
    public FraudCheckResponse checkFraud(UUID orderId, UUID userId, BigDecimal amount, int itemCount) {
        FraudCheckRequest req = new FraudCheckRequest(
                orderId.toString(),
                userId.toString(),
                amount.doubleValue(),
                itemCount,
                30,
                1
        );

        return aiWebClient.post()
                .uri("/api/v1/fraud/check")
                .bodyValue(req)
                .retrieve()
                .bodyToMono(FraudCheckResponse.class)
                .timeout(Duration.ofMillis(800))
                .block();
    }

    public FraudCheckResponse checkFraudFallback(UUID orderId, UUID userId, BigDecimal amount, int itemCount, Throwable t) {
        log.warn("AI service fraud check fallback triggered for order {}: {}", orderId, t != null ? t.getMessage() : "timeout");
        return new FraudCheckResponse(
                orderId.toString(),
                0.0,
                "LOW",
                Collections.emptyList(),
                "APPROVE"
        );
    }
}
