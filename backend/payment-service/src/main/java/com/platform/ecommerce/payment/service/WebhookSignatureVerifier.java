package com.platform.ecommerce.payment.service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

/**
 * HMAC-SHA256 verification for the payment webhook. No real gateway is wired up, so this is a
 * generic provider-agnostic scheme (a real integration would use the provider's own format, e.g.
 * Stripe-Signature). SOME verification is required: the webhook used to trust any caller's JSON
 * body, so anyone who could reach it could mark any payment SUCCEEDED. Pure Java, unit-tested.
 */
public final class WebhookSignatureVerifier {

    private static final String ALGORITHM = "HmacSHA256";

    private WebhookSignatureVerifier() {}

    /** Hex-encoded HMAC-SHA256 of {@code payload} under {@code secret}. */
    public static String sign(String payload, String secret) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), ALGORITHM));
            byte[] raw = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(raw.length * 2);
            for (byte b : raw) {
                hex.append(Character.forDigit((b >> 4) & 0xF, 16)).append(Character.forDigit(b & 0xF, 16));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("HMAC-SHA256 unavailable", e);
        }
    }

    /** Constant-time comparison, so timing doesn't reveal how many leading characters matched. */
    public static boolean isValid(String payload, String providedSignatureHex, String secret) {
        if (payload == null || providedSignatureHex == null || providedSignatureHex.isBlank()
                || secret == null || secret.isBlank()) {
            return false;
        }
        String expected = sign(payload, secret);
        String provided = providedSignatureHex.trim().toLowerCase(Locale.ROOT);
        if (expected.length() != provided.length()) return false;
        int diff = 0;
        for (int i = 0; i < expected.length(); i++) {
            diff |= expected.charAt(i) ^ provided.charAt(i);
        }
        return diff == 0;
    }
}
