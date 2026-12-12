package com.platform.ecommerce.payment.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WebhookSignatureVerifierTest {

    private static final String SECRET = "test-webhook-secret-value";
    private static final String BODY = "{\"providerReference\":\"pr_123\",\"status\":\"SUCCEEDED\"}";

    @Test
    void validSignature_isAccepted() {
        assertTrue(WebhookSignatureVerifier.isValid(BODY, WebhookSignatureVerifier.sign(BODY, SECRET), SECRET));
    }

    @Test
    void signatureIsCaseInsensitiveHex() {
        assertTrue(WebhookSignatureVerifier.isValid(BODY, WebhookSignatureVerifier.sign(BODY, SECRET).toUpperCase(), SECRET));
    }

    @Test
    void wrongSecret_isRejected() {
        assertFalse(WebhookSignatureVerifier.isValid(BODY, WebhookSignatureVerifier.sign(BODY, SECRET), "a-different-secret"));
    }

    @Test
    void tamperedBody_isRejected() {
        String sig = WebhookSignatureVerifier.sign(BODY, SECRET);
        assertFalse(WebhookSignatureVerifier.isValid(BODY.replace("SUCCEEDED", "FAILED   "), sig, SECRET));
    }

    @Test
    void missingOrBlankInputs_areRejected_neverThrow() {
        assertFalse(WebhookSignatureVerifier.isValid(BODY, null, SECRET));
        assertFalse(WebhookSignatureVerifier.isValid(BODY, "", SECRET));
        assertFalse(WebhookSignatureVerifier.isValid(BODY, "   ", SECRET));
        assertFalse(WebhookSignatureVerifier.isValid(BODY, "abc123", null));
        assertFalse(WebhookSignatureVerifier.isValid(BODY, "abc123", ""));
        assertFalse(WebhookSignatureVerifier.isValid(null, "abc123", SECRET));
    }

    @Test
    void differentSecrets_produceDifferentSignatures() {
        assertNotEquals(WebhookSignatureVerifier.sign(BODY, SECRET), WebhookSignatureVerifier.sign(BODY, "other"));
    }

    @Test
    void signatureIsDeterministic_64HexChars() {
        String sig = WebhookSignatureVerifier.sign(BODY, SECRET);
        assertTrue(sig.matches("[0-9a-f]{64}"), "expected 64 lowercase hex chars, got: " + sig);
        assertTrue(sig.equals(WebhookSignatureVerifier.sign(BODY, SECRET)));
    }
}
