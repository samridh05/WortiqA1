package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.AuthResponse;
import com.netzwerk.vocab.dto.AuthUserResponse;
import com.netzwerk.vocab.dto.GoogleAuthRequest;
import com.netzwerk.vocab.dto.LoginRequest;
import com.netzwerk.vocab.dto.RegisterRequest;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.exception.DuplicateWordException;
import com.netzwerk.vocab.exception.ResourceNotFoundException;
import com.netzwerk.vocab.repository.UserRepository;
import com.netzwerk.vocab.security.JwtService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Optional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final Clock clock;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleTokenVerifier googleTokenVerifier;

    public AuthService(
            Clock clock,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            GoogleTokenVerifier googleTokenVerifier
    ) {
        this.clock = clock;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.googleTokenVerifier = googleTokenVerifier;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String displayName = request.displayName().trim();

        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new DuplicateWordException("An account with this email already exists.");
        }

        AppUser user = new AppUser(
                email,
                displayName,
                passwordEncoder.encode(request.password()),
                LocalDateTime.now(clock)
        );
        user.setAuthProvider("LOCAL");
        AppUser saved = userRepository.save(user);
        String token = jwtService.generateToken(saved);
        return new AuthResponse(token, AuthUserResponse.from(saved));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        Optional<AppUser> userOpt = userRepository.findByEmailIgnoreCase(email);
        if (userOpt.isEmpty()) {
            log.warn("Failed login attempt for email={} reason={}", email, "user_not_found");
            throw new BadCredentialsException("Invalid email or password.");
        }

        AppUser user = userOpt.get();
        if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
            log.warn("Failed login attempt for email={} reason={}", email, "google_only_account");
            throw new BadCredentialsException(
                    "This account uses Google Sign-In. Continue with Google or reset your password."
            );
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            log.warn("Failed login attempt for email={} reason={}", email, "invalid_password");
            throw new BadCredentialsException("Invalid email or password.");
        }

        String token = jwtService.generateToken(user);
        return new AuthResponse(token, AuthUserResponse.from(user));
    }

    @Transactional
    public AuthResponse loginWithGoogle(GoogleAuthRequest request) {
        GoogleTokenVerifier.GoogleIdentity identity = googleTokenVerifier.verify(request.idToken());

        AppUser user = userRepository.findByGoogleSub(identity.sub())
                .orElseGet(() -> linkOrCreateGoogleUser(identity));

        String token = jwtService.generateToken(user);
        return new AuthResponse(token, AuthUserResponse.from(user));
    }

    @Transactional(readOnly = true)
    public AuthUserResponse me(Long userId) {
        AppUser user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
        return AuthUserResponse.from(user);
    }

    private AppUser linkOrCreateGoogleUser(GoogleTokenVerifier.GoogleIdentity identity) {
        Optional<AppUser> existingByEmail = userRepository.findByEmailIgnoreCase(identity.email());
        if (existingByEmail.isPresent()) {
            AppUser existing = existingByEmail.get();
            existing.setGoogleSub(identity.sub());
            if (existing.getPasswordHash() != null && !existing.getPasswordHash().isBlank()) {
                existing.setAuthProvider("BOTH");
            } else {
                existing.setAuthProvider("GOOGLE");
            }
            return userRepository.save(existing);
        }

        AppUser newUser = new AppUser();
        newUser.setEmail(identity.email());
        newUser.setDisplayName(identity.displayName());
        newUser.setPasswordHash(null);
        newUser.setAuthProvider("GOOGLE");
        newUser.setGoogleSub(identity.sub());
        newUser.setCreatedAt(LocalDateTime.now(clock));
        return userRepository.save(newUser);
    }
}
