package com.platform.ecommerce.product.service;

import java.util.UUID;

/** Who may modify a product. Previously ANY retailer could edit or deactivate ANY product. Pure logic. */
public final class ProductAccessPolicy {

    private ProductAccessPolicy() {}

    /** Admins may modify anything; a retailer only their own. An unowned legacy row is admin-only. */
    public static boolean canModify(UUID productOwner, UUID caller, boolean admin) {
        if (admin) return true;
        return productOwner != null && productOwner.equals(caller);
    }
}
