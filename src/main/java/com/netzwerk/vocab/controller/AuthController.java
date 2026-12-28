package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.dto.AuthResponse;
import com.netzwerk.vocab.dto.AuthUserResponse;
import com.netzwerk.vocab.dto.ChangePasswordRequest;
import com.netzwerk.vocab.dto.ChangePasswordResponse;
import com.netzwerk.vocab.dto.ErrorResponse;
import com.netzwerk.vocab.dto.ForgotPasswordRequest;
import com.netzwerk.vocab.dto.GoogleAuthRequest;
import com.netzwerk.vocab.dto.LoginRequest;
import com.netzwerk.vocab.dto.RegisterRequest;
import com.netzwerk.vocab.dto.ResetPasswordRequest;
import com.netzwerk.vocab.dto.UpdateProfileRequest;
import com.netzwerk.vocab.dto.VerifyOtpRequest;
import com.netzwerk.vocab.security.CurrentUserService;
import com.netzwerk.vocab.service.AuthService;
import com.netzwerk.vocab.service.PasswordResetService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;
    private final CurrentUserService currentUserService;
    private final Clock clock;

    public AuthController(
            AuthService authService,
            PasswordResetService passwordResetService,
            CurrentUserService currentUserService,
            Clock clock
    ) {
        this.authService = authService;
        this.passwordResetService = passwordResetService;
        this.currentUserService = currentUserService;
        this.clock = clock;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/oauth/google")
    public ResponseEntity<AuthResponse> loginWithGoogle(@Valid @RequestBody GoogleAuthRequest request) {
        return ResponseEntity.ok(authService.loginWithGoogle(request));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        passwordResetService.requestReset(request.email());
        return ResponseEntity.ok(Map.of(
                "message", "If an account exists for that email, a 6-digit reset code has been sent."
        ));
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<Map<String, String>> verifyOtp(@Valid @RequestBody VerifyOtpRequest request) {
        passwordResetService.verifyOtp(request.email(), request.otp());
        return ResponseEntity.ok(Map.of("message", "Reset code verified."));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        passwordResetService.resetPassword(request.email(), request.otp(), request.newPassword());
        return ResponseEntity.ok(Map.of("message", "Password updated. You can now sign in."));
    }

    @GetMapping("/me")
    public ResponseEntity<AuthUserResponse> me() {
        return ResponseEntity.ok(authService.me(currentUserService.getCurrentUserId()));
    }

    @PutMapping("/profile")
    public ResponseEntity<AuthUserResponse> updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        return ResponseEntity.ok(authService.updateProfile(currentUserService.getCurrentUserId(), request));
    }

    @PostMapping("/change-password")
    public ResponseEntity<ChangePasswordResponse> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        return ResponseEntity.ok(authService.changePassword(currentUserService.getCurrentUserId(), request));
    }

    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<ErrorResponse> handleBadCredentials(BadCredentialsException ex) {
        return buildErrorResponse(HttpStatus.UNAUTHORIZED, ex.getMessage());
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex) {
        return buildErrorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
    }

    private ResponseEntity<ErrorResponse> buildErrorResponse(HttpStatus status, String message) {
        ErrorResponse body = new ErrorResponse(
                LocalDateTime.now(clock),
                status.value(),
                status.getReasonPhrase(),
                message
        );
        return ResponseEntity.status(status).body(body);
    }
}
