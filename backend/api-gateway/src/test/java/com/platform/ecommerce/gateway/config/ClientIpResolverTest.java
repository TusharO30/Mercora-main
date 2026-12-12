package com.platform.ecommerce.gateway.config;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ClientIpResolverTest {

    private static final String PEER = "10.0.0.9"; // the ingress, as seen by the gateway

    @Test
    void withNoTrustedProxies_theHeaderIsIgnoredEntirely() {
        assertEquals(PEER, ClientIpResolver.resolve("1.2.3.4", PEER, 0));
        assertEquals(PEER, ClientIpResolver.resolve("1.2.3.4, 5.6.7.8", PEER, 0));
    }

    @Test
    void oneTrustedProxy_usesTheLastEntry_whichOurProxyAppended() {
        assertEquals("203.0.113.7", ClientIpResolver.resolve("203.0.113.7", PEER, 1));
    }

    @Test
    void aClientCannotChooseItsOwnBucketByPrependingToTheHeader() {
        // The attacker sends "X-Forwarded-For: 1.1.1.1"; our ingress appends the real peer 203.0.113.7.
        assertEquals("203.0.113.7", ClientIpResolver.resolve("1.1.1.1, 203.0.113.7", PEER, 1));
        assertEquals("203.0.113.7", ClientIpResolver.resolve("8.8.8.8, 9.9.9.9, 203.0.113.7", PEER, 1));
    }

    @Test
    void twoTrustedProxies_usesTheSecondFromTheRight() {
        // client -> cloud LB (appends client) -> ingress (appends LB) -> gateway
        assertEquals("203.0.113.7", ClientIpResolver.resolve("203.0.113.7, 35.1.2.3", PEER, 2));
        assertEquals("203.0.113.7", ClientIpResolver.resolve("1.1.1.1, 203.0.113.7, 35.1.2.3", PEER, 2));
    }

    @Test
    void fewerEntriesThanTrustedHops_meansTheHeaderDidNotComeThroughOurChain() {
        assertEquals(PEER, ClientIpResolver.resolve("203.0.113.7", PEER, 2));
    }

    @Test
    void missingOrBlankHeader_fallsBackToThePeer() {
        assertEquals(PEER, ClientIpResolver.resolve(null, PEER, 1));
        assertEquals(PEER, ClientIpResolver.resolve("   ", PEER, 1));
    }

    @Test
    void garbageCannotBecomeARateLimitKey() {
        assertEquals(PEER, ClientIpResolver.resolve("not-an-ip", PEER, 1));
        assertEquals(PEER, ClientIpResolver.resolve("1.2.3.4; DROP", PEER, 1));
        assertEquals(PEER, ClientIpResolver.resolve("x".repeat(200), PEER, 1));
        assertEquals(PEER, ClientIpResolver.resolve("12345", PEER, 1)); // digits only: no separator
    }

    @Test
    void ipv6IsAccepted() {
        assertEquals("2001:db8::1", ClientIpResolver.resolve("2001:db8::1", PEER, 1));
    }
}
