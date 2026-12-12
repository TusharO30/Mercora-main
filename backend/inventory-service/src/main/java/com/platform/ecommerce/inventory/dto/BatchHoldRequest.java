package com.platform.ecommerce.inventory.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/**
 * Hold several products for one user atomically (all or nothing).
 * {@code requestId} makes a client retry safe: replaying the same id after a timeout returns the
 * original success instead of deducting stock a second time. The pattern also guarantees it
 * cannot inject anything into a Redis key.
 */
public record BatchHoldRequest(
        @NotNull UUID userId,
        @NotNull @Pattern(regexp = "[A-Za-z0-9_-]{1,64}") String requestId,
        @NotEmpty @Size(max = 50) List<@Valid Line> items
) {
    public record Line(@NotNull UUID productId, @Min(1) int quantity) {}
}
