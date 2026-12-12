package com.platform.ecommerce.gateway.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import reactor.core.publisher.Mono;

@Configuration
public class RateLimiterConfig {

    /**
     * How many proxies in front of the gateway are ours (ingress, cloud load balancer, CDN...).
     * 0 = trust nothing and use the TCP peer. Set it to the real number in each environment (e.g. 1 for
     * ingress-nginx alone, 2 for a cloud LB + ingress), otherwise either every anonymous user shares one
     * bucket (too low) or a client can spoof its own bucket (too high).
     */
    @Value("${gateway.trusted-proxy-hops:0}")
    private int trustedProxyHops;

    /**
     * Resolves the RequestRateLimiter's bucket key. Authenticated requests are limited per user; anonymous
     * ones per client IP. The X-User-Id header is only ever set by JwtAuthGlobalFilter AFTER it strips any
     * inbound copy, so a client cannot pick its own bucket by sending that header.
     */
    @Bean
    public KeyResolver rateLimiterKeyResolver() {
        return exchange -> {
            String userId = exchange.getRequest().getHeaders().getFirst("X-User-Id");
            if (userId != null) {
                return Mono.just("user:" + userId);
            }
            String remote = exchange.getRequest().getRemoteAddress() != null
                    ? exchange.getRequest().getRemoteAddress().getAddress().getHostAddress()
                    : "unknown";
            String ip = ClientIpResolver.resolve(
                    exchange.getRequest().getHeaders().getFirst("X-Forwarded-For"), remote, trustedProxyHops);
            return Mono.just("ip:" + ip);
        };
    }
}
