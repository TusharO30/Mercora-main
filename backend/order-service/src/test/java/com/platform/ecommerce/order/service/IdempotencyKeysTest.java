package com.platform.ecommerce.order.service;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class IdempotencyKeysTest {

    @Test
    void acceptsSafeKeys() {
        assertTrue(IdempotencyKeys.isValid("abcdefgh"));
        assertTrue(IdempotencyKeys.isValid("550e8400-e29b-41d4-a716-446655440000"));
        assertTrue(IdempotencyKeys.isValid("A_b-C_1234"));
    }

    @Test
    void rejectsAnythingThatCouldInjectIntoARedisKeyOrIsOutOfBounds() {
        assertFalse(IdempotencyKeys.isValid(null));
        assertFalse(IdempotencyKeys.isValid(""));
        assertFalse(IdempotencyKeys.isValid("short"));
        assertFalse(IdempotencyKeys.isValid("x".repeat(65)));
        assertFalse(IdempotencyKeys.isValid("has space 123"));
        assertFalse(IdempotencyKeys.isValid("colon:inside123"));
        assertFalse(IdempotencyKeys.isValid("new\nline12345"));
        assertFalse(IdempotencyKeys.isValid("star*glob1234"));
    }

    @Test
    void doneValueRoundTrips() {
        UUID id = UUID.randomUUID();
        assertEquals(id, IdempotencyKeys.parseDone(IdempotencyKeys.doneValue(id)));
    }

    @Test
    void inProgressAndCorruptValuesAreNotDone() {
        assertNull(IdempotencyKeys.parseDone(IdempotencyKeys.IN_PROGRESS));
        assertNull(IdempotencyKeys.parseDone(null));
        assertNull(IdempotencyKeys.parseDone("O:not-a-uuid"));
        assertNull(IdempotencyKeys.parseDone("garbage"));
    }
}
