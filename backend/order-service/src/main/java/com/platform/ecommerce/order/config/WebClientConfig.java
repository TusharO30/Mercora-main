package com.platform.ecommerce.order.config;

import io.netty.channel.ChannelOption;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;
import reactor.netty.resources.ConnectionProvider;

import java.time.Duration;

/**
 * Outbound HTTP clients with explicit limits. Without them a slow or hung dependency pins a thread
 * per request indefinitely and the failure cascades up through the gateway.
 */
@Configuration
public class WebClientConfig {

    @Value("${services.inventory.base-url:http://localhost:8082}")
    private String inventoryBaseUrl;

    @Value("${services.product.base-url:http://localhost:8083}")
    private String productBaseUrl;

    @Value("${services.ai.base-url:http://localhost:8000}")
    private String aiBaseUrl;

    @Value("${services.http.connect-timeout-ms:500}")
    private int connectTimeoutMs;

    @Value("${services.http.response-timeout-ms:2000}")
    private long responseTimeoutMs;

    @Value("${services.http.max-connections:200}")
    private int maxConnections;

    @Value("${services.http.pending-acquire-timeout-ms:1000}")
    private long pendingAcquireTimeoutMs;

    @Bean
    public WebClient inventoryWebClient() {
        return build("inventory", inventoryBaseUrl);
    }

    @Bean
    public WebClient productWebClient() {
        return build("product", productBaseUrl);
    }

    @Bean
    public WebClient aiWebClient() {
        return build("ai", aiBaseUrl);
    }

    private WebClient build(String name, String baseUrl) {
        ConnectionProvider pool = ConnectionProvider.builder(name)
                .maxConnections(maxConnections)
                // fail fast instead of queueing unboundedly when every connection is busy
                .pendingAcquireTimeout(Duration.ofMillis(pendingAcquireTimeoutMs))
                .maxIdleTime(Duration.ofSeconds(30))
                .build();
        HttpClient http = HttpClient.create(pool)
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, connectTimeoutMs)
                .responseTimeout(Duration.ofMillis(responseTimeoutMs));
        return WebClient.builder()
                .baseUrl(baseUrl)
                .clientConnector(new ReactorClientHttpConnector(http))
                .build();
    }
}
