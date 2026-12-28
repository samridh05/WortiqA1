package com.netzwerk.vocab.service;

import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.PasswordResetOtp;
import com.netzwerk.vocab.exception.BadRequestException;
import com.netzwerk.vocab.repository.PasswordResetOtpRepository;
import com.netzwerk.vocab.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-28T10:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDateTime NOW = LocalDateTime.now(FIXED_CLOCK);

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordResetOtpRepository otpRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private EmailService emailService;

    private PasswordResetService service;
    private AppUser user;

    @BeforeEach
    void setUp() {
        service = new PasswordResetService(FIXED_CLOCK, userRepository, otpRepository, passwordEncoder, emailService);
        user = new AppUser("alice@example.com", "Alice", "$2a$old", NOW.minusDays(1));
        user.setId(1L);
        user.setAuthProvider("LOCAL");
    }

    @Test
    void requestResetSilentlySucceedsOnUnknownEmail() {
        when(userRepository.findByEmailIgnoreCase("ghost@example.com")).thenReturn(Optional.empty());

        assertThatCode(() -> service.requestReset("  GHOST@example.com  ")).doesNotThrowAnyException();

        verify(otpRepository, never()).save(any());
        verify(emailService, never()).sendPasswordResetOtp(anyString(), anyString(), anyString());
    }

    @Test
    void requestResetThrottlesAfterFivePerHour() {
        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(otpRepository.countByUser_IdAndCreatedAtAfter(1L, NOW.minusHours(1))).thenReturn(5L);

        assertThatCode(() -> service.requestReset("alice@example.com")).doesNotThrowAnyException();

        verify(otpRepository, never()).save(any());
        verify(emailService, never()).sendPasswordResetOtp(anyString(), anyString(), anyString());
    }

    @Test
    void requestResetStoresSha256HexHashNeverRawOtp() {
        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(otpRepository.countByUser_IdAndCreatedAtAfter(1L, NOW.minusHours(1))).thenReturn(0L);

        service.requestReset("alice@example.com");

        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendPasswordResetOtp(
                org.mockito.ArgumentMatchers.eq("alice@example.com"),
                org.mockito.ArgumentMatchers.eq("Alice"),
                otpCaptor.capture()
        );
        String rawOtp = otpCaptor.getValue();
        assertThat(rawOtp).matches("\\d{6}");

        ArgumentCaptor<PasswordResetOtp> recordCaptor = ArgumentCaptor.forClass(PasswordResetOtp.class);
        verify(otpRepository).save(recordCaptor.capture());
        PasswordResetOtp saved = recordCaptor.getValue();
        assertThat(saved.getOtpHash()).isEqualTo(sha256Hex(rawOtp));
        assertThat(saved.getOtpHash()).isNotEqualTo(rawOtp);
        assertThat(saved.getOtpHash()).hasSize(64);
        assertThat(saved.getExpiresAt()).isEqualTo(NOW.plusMinutes(10));
        assertThat(saved.isUsed()).isFalse();
        assertThat(saved.getAttempts()).isZero();
    }

    @Test
    void wrongOtpIncrementsAttemptsAndLocksOutAfterFiveTries() {
        PasswordResetOtp record = new PasswordResetOtp(user, sha256Hex("123456"), NOW.plusMinutes(10), NOW);
        record.setAttempts(0);
        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(otpRepository.findTopByUser_IdAndUsedFalseOrderByCreatedAtDesc(1L)).thenReturn(Optional.of(record));

        for (int expectedAttempt = 1; expectedAttempt <= 5; expectedAttempt++) {
            assertThatThrownBy(() -> service.verifyOtp("alice@example.com", "000000"))
                    .isInstanceOf(BadRequestException.class);
            assertThat(record.getAttempts()).isEqualTo(expectedAttempt);
        }

        // 6th try with the CORRECT OTP must still fail because attempts >= 5.
        assertThatThrownBy(() -> service.verifyOtp("alice@example.com", "123456"))
                .isInstanceOf(BadRequestException.class);
        assertThat(record.getAttempts()).isEqualTo(5);
    }

    @Test
    void expiredOtpFailsCleanly() {
        PasswordResetOtp expired = new PasswordResetOtp(user, sha256Hex("654321"), NOW.minusSeconds(1), NOW.minusMinutes(11));
        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(otpRepository.findTopByUser_IdAndUsedFalseOrderByCreatedAtDesc(1L)).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> service.verifyOtp("alice@example.com", "654321"))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.resetPassword("alice@example.com", "654321", "NewPass123!"))
                .isInstanceOf(BadRequestException.class);

        verify(userRepository, never()).save(any());
    }

    @Test
    void validResetPasswordMarksUsedUpdatesBcryptAndUpgradesGoogleToBoth() {
        user.setAuthProvider("GOOGLE");
        user.setPasswordHash(null);
        PasswordResetOtp record = new PasswordResetOtp(user, sha256Hex("482910"), NOW.plusMinutes(5), NOW);

        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(otpRepository.findTopByUser_IdAndUsedFalseOrderByCreatedAtDesc(1L)).thenReturn(Optional.of(record));
        when(passwordEncoder.encode("NewSecret123!")).thenReturn("$2a$newHash");

        service.resetPassword("alice@example.com", "482910", "NewSecret123!");

        assertThat(record.isUsed()).isTrue();
        assertThat(user.getPasswordHash()).isEqualTo("$2a$newHash");
        assertThat(user.getAuthProvider()).isEqualTo("BOTH");
        verify(otpRepository).save(record);
        verify(userRepository).save(user);
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new RuntimeException(ex);
        }
    }
}
