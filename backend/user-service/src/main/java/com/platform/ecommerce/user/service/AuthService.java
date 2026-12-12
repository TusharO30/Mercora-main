package com.platform.ecommerce.user.service;

import com.platform.ecommerce.user.config.JwtTokenProvider;
import com.platform.ecommerce.user.dto.AuthDtos.AuthResponse;
import com.platform.ecommerce.user.dto.AuthDtos.LoginRequest;
import com.platform.ecommerce.user.dto.AuthDtos.RegisterRequest;
import com.platform.ecommerce.user.entity.User;
import com.platform.ecommerce.user.exception.DuplicateEmailException;
import com.platform.ecommerce.user.exception.InvalidCredentialsException;
import com.platform.ecommerce.user.repository.UserRepository;
import com.platform.ecommerce.user.exception.RoleNotAllowedException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.EnumSet;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;

    /**
     * Roles a caller may pick for themselves. ADMIN is deliberately absent: the register
     * endpoint is public, so accepting a client-supplied role verbatim let anyone mint an
     * admin account. Admins must be provisioned out-of-band (SQL / an admin-only endpoint).
     */
    private static final Set<User.Role> SELF_SERVICE_ROLES =
            EnumSet.of(User.Role.CUSTOMER, User.Role.RETAILER, User.Role.BULK_BUYER);

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        User.Role role = request.role() != null ? request.role() : User.Role.CUSTOMER;
        if (!SELF_SERVICE_ROLES.contains(role)) {
            throw new RoleNotAllowedException(role);
        }
        if (userRepository.existsByEmail(request.email())) {
            throw new DuplicateEmailException(request.email());
        }

        User user = User.builder()
                .email(request.email())
                .passwordHash(passwordEncoder.encode(request.password()))
                .fullName(request.fullName())
                .role(role)
                .active(true)
                .build();

        User saved = userRepository.save(user);
        return buildAuthResponse(saved);
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(request.email())
                .orElseThrow(InvalidCredentialsException::new);

        if (!user.isActive() || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new InvalidCredentialsException();
        }

        return buildAuthResponse(user);
    }

    private AuthResponse buildAuthResponse(User user) {
        String token = jwtTokenProvider.generateToken(user);
        return new AuthResponse(
                token, "Bearer", jwtTokenProvider.getExpirationSeconds(),
                user.getEmail(), user.getRole());
    }
}
