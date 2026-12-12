package com.platform.ecommerce.gateway.config;

/**
 * Works out the real client IP for rate limiting. Pure Java, unit-tested.
 *
 * Behind a load balancer / ingress the TCP peer is the proxy, not the user - keying on it would put
 * every anonymous user in ONE bucket. But X-Forwarded-For is client-controlled: a client can send
 * "X-Forwarded-For: 1.2.3.4" and each trusted proxy only APPENDS to it. So the only trustworthy entry
 * is the one added by our own outermost proxy: the Nth from the RIGHT, where N is the number of proxies
 * we control. The leftmost entry (what naive code reads) is exactly the one an attacker chooses.
 */
public final class ClientIpResolver {

    private ClientIpResolver() {}

    /**
     * @param xForwardedFor raw header value, may be null
     * @param remoteAddress the TCP peer address
     * @param trustedProxyHops how many proxies in front of the gateway are ours (0 = none: ignore the header)
     */
    public static String resolve(String xForwardedFor, String remoteAddress, int trustedProxyHops) {
        if (trustedProxyHops <= 0 || xForwardedFor == null || xForwardedFor.isBlank()) {
            return remoteAddress;
        }
        String[] parts = xForwardedFor.split(",");
        if (parts.length < trustedProxyHops) {
            // Fewer hops than we expect: the header did not come through our proxy chain. Do not trust it.
            return remoteAddress;
        }
        String candidate = parts[parts.length - trustedProxyHops].trim();
        return looksLikeIp(candidate) ? candidate : remoteAddress;
    }

    /** Cheap shape check so garbage can never become an unbounded set of Redis keys. */
    static boolean looksLikeIp(String s) {
        if (s.length() < 2 || s.length() > 45) return false;
        boolean separator = false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '.' || c == ':') {
                separator = true;
            } else if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) {
                return false;
            }
        }
        return separator;
    }
}
