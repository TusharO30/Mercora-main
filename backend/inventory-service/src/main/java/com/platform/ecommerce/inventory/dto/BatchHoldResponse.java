package com.platform.ecommerce.inventory.dto;

import java.util.UUID;

/**
 * status: SUCCESS | REPLAY (success=true, already applied) | INSUFFICIENT_STOCK | ALREADY_HELD | INVALID.
 * On a failure, failedProductId names the offending line; nothing was held for any line.
 */
public record BatchHoldResponse(
        boolean success,
        String status,
        UUID failedProductId,
        long remainingStock,
        String message
) {}
