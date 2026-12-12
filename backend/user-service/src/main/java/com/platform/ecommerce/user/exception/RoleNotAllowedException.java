package com.platform.ecommerce.user.exception;

import com.platform.ecommerce.user.entity.User;

/** Thrown when a caller tries to self-register with a privileged role (e.g. ADMIN). */
public class RoleNotAllowedException extends RuntimeException {
    public RoleNotAllowedException(User.Role role) {
        super("Role " + role + " cannot be self-assigned");
    }
}
