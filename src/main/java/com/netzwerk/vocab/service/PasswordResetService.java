package com.netzwerk.vocab.service;

import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.PasswordResetOtp;
import com.netzwerk.vocab.exception.BadRequestException;
import com.netzwerk.vocab.repository.PasswordResetOtpRepository;
import com.netzwerk.vocab.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;

@Service
public class PasswordResetService {

    private static final int OTP_EXPIRY_MINUTES = 10;
    private static final int MAX_REQUESTS_PER_HOUR = 5;
    private static final int MAX_ATTEMPTS = 5;
    private static final String INVALID_OTP_MESSAGE = "Invalid or expired reset code.";

    private final Clock clock;
    private final UserRepository userRepository;
    private final PasswordResetOtpRepository otpRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final SecureRandom secureRandom = new SecureRandom();

    public PasswordResetService(
            Clock clock,
            UserRepository userRepository,
            PasswordResetOtpRepository otpRepository,
            PasswordEncoder passwordEncoder,
            EmailService emailService
    ) {
        this.clock = clock;
        this.userRepository = userRepository;
        this.otpRepository = otpRepository;
        this.passwordEncoder = passwordEncoder;
        this.emailService = emailService;
    }

    @Transactional
    public void requestReset(String rawEmail) {
        if (rawEmail == null || rawEmail.isBlank()) {
            return;
        }
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        Optional<AppUser> userOpt = userRepository.findByEmailIgnoreCase(email);
        if (userOpt.isEmpty()) {
            return;
        }

        AppUser user = userOpt.get();
        LocalDateTime now = LocalDateTime.now(clock);
        long recentCount = otpRepository.countByUser_IdAndCreatedAtAfter(user.getId(), now.minusHours(1));
        if (recentCount >= MAX_REQUESTS_PER_HOUR) {
            return;
        }

        String otp = String.format("%06d", secureRandom.nextInt(1_000_000));
        PasswordResetOtp record = new PasswordResetOtp(
                user,
                sha256Hex(otp),
                now.plusMinutes(OTP_EXPIRY_MINUTES),
                now
        );
        otpRepository.save(record);
        emailService.sendPasswordResetOtp(user.getEmail(), user.getDisplayName(), otp);
    }

    @Transactional(noRollbackFor = BadRequestException.class)
    public void verifyOtp(String rawEmail, String otp) {
        validateLatestOtp(rawEmail, otp);
    }

    @Transactional(noRollbackFor = BadRequestException.class)
    public void resetPassword(String rawEmail, String otp, String newPassword) {
        PasswordResetOtp record = validateLatestOtp(rawEmail, otp);
        record.setUsed(true);
        otpRepository.save(record);

        AppUser user = record.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        if ("GOOGLE".equals(user.getAuthProvider())) {
            user.setAuthProvider("BOTH");
        }
        userRepository.save(user);
    }

    private PasswordResetOtp validateLatestOtp(String rawEmail, String otp) {
        if (rawEmail == null || rawEmail.isBlank() || otp == null || otp.isBlank()) {
            throw new BadRequestException(INVALID_OTP_MESSAGE);
        }

        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        AppUser user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new BadRequestException(INVALID_OTP_MESSAGE));

        PasswordResetOtp record = otpRepository.findTopByUser_IdAndUsedFalseOrderByCreatedAtDesc(user.getId())
                .orElseThrow(() -> new BadRequestException(INVALID_OTP_MESSAGE));

        LocalDateTime now = LocalDateTime.now(clock);
        if (record.isUsed() || !record.getExpiresAt().isAfter(now) || record.getAttempts() >= MAX_ATTEMPTS) {
            throw new BadRequestException(INVALID_OTP_MESSAGE);
        }

        byte[] expectedBytes = record.getOtpHash().getBytes(StandardCharsets.UTF_8);
        byte[] providedBytes = sha256Hex(otp.trim()).getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(providedBytes, expectedBytes)) {
            record.setAttempts(record.getAttempts() + 1);
            otpRepository.save(record);
            throw new BadRequestException(INVALID_OTP_MESSAGE);
        }

        return record;
    }

    private String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
