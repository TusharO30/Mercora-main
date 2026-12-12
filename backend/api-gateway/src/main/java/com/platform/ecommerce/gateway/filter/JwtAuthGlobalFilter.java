package com.platform.ecommerce.gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import jakarta.annotation.PostConstruct;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Validates JWTs at the edge before any request reaches a downstream
 * service. Public auth endpoints are excluded via a simple path prefix
 * check; everything else must carry a valid Bearer token. On success, the
 * filter forwards resolved identity as headers so downstream services
 * don't need to be internet-reachable / re-expose auth endpoints - though
 * per defense-in-depth, each service still independently re-validates the
 * JWT itself (see each service's JwtAuthFilter).
 */
@Component
public class JwtAuthGlobalFilter implements GlobalFilter, Ordered {

    @Value("${jwt.secret}")
    private String jwtSecret;

    private static final List<String> PUBLIC_PATHS = List.of(
            "/api/v1/auth/register",
            "/api/v1/auth/login",
            "/api/v1/products/search",
            "/api/v1/inventory/stream",   // SSE stock updates - public, shoppers needn't be signed in to browse
            "/api/v1/inventory/stock",    // bulk live-stock read (GET) - public, used on listing pages
            "/api/v1/payments/webhook",   // called by the payment provider, not a user: authenticated by its HMAC signature instead
            "/actuator/health"
    );
    // NOTE: /api/v1/inventory/hold, /release, /bulk-lock, /bulk-release are intentionally NOT
    // routed by this gateway at all (see application.yml's inventory-service route) - they are
    // server-to-server calls order-service makes directly over internal DNS, using the userId it
    // already extracted from the CALLER's own validated JWT. /hold used to be listed here as a
    // public path ("hold endpoint itself validates identity via body"): that let anyone place or
    // grief a hold as ANY userId with no authentication at all.

    private SecretKey signingKey;

    /** Built once: it used to be re-derived from the secret on every single request. */
    @PostConstruct
    void init() {
        signingKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        // Identity headers are OURS to set. Strip any copy the client sent, on EVERY path: on public paths
        // nothing below sets them, so a forged X-User-Id would otherwise survive and (a) let a client pick
        // its own rate-limit bucket (rotate the value => unlimited fresh buckets on /login) and (b) reach
        // downstream services looking like gateway-verified identity.
        ServerHttpRequest sanitized = exchange.getRequest().mutate()
                .headers(h -> {
                    h.remove("X-User-Id");
                    h.remove("X-User-Email");
                })
                .build();
        exchange = exchange.mutate().request(sanitized).build();

        String path = exchange.getRequest().getURI().getPath();

        boolean isPublicGet = "GET".equals(exchange.getRequest().getMethod().name())
                && (path.equals("/api/v1/products") || path.startsWith("/api/v1/products/"));

        if (PUBLIC_PATHS.stream().anyMatch(path::startsWith) || isPublicGet) {
            return chain.filter(exchange);
        }

        ServerHttpRequest request = exchange.getRequest();
        String authHeader = request.getHeaders().getFirst("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return unauthorized(exchange, "Missing or malformed Authorization header");
        }

        try {
            String token = authHeader.substring(7);
            Claims claims = Jwts.parser().verifyWith(signingKey).build().parseSignedClaims(token).getPayload();

            ServerHttpRequest mutatedRequest = request.mutate()
                    .header("X-User-Id", claims.get("userId", String.class))
                    .header("X-User-Email", claims.getSubject())
                    .build();

            return chain.filter(exchange.mutate().request(mutatedRequest).build());
        } catch (JwtException | IllegalArgumentException e) {
            return unauthorized(exchange, "Invalid or expired token");
        }
    }

    private Mono<Void> unauthorized(ServerWebExchange exchange, String message) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(HttpStatus.UNAUTHORIZED);
        response.getHeaders().add("Content-Type", "application/json");
        byte[] body = ("{\"error\":\"" + message + "\"}").getBytes();
        return response.writeWith(Mono.just(response.bufferFactory().wrap(body)));
    }

    @Override
    public int getOrder() {
        return -1; // run before routing
    }
}
