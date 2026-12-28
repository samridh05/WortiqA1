package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.AuthResponse;
import com.netzwerk.vocab.dto.AuthUserResponse;
import com.netzwerk.vocab.dto.ChangePasswordRequest;
import com.netzwerk.vocab.dto.ChangePasswordResponse;
import com.netzwerk.vocab.dto.GoogleAuthRequest;
import com.netzwerk.vocab.dto.LoginRequest;
import com.netzwerk.vocab.dto.RegisterRequest;
import com.netzwerk.vocab.dto.UpdateProfileRequest;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.exception.BadRequestException;
import com.netzwerk.vocab.exception.DuplicateWordException;
import com.netzwerk.vocab.exception.ResourceNotFoundException;
import com.netzwerk.vocab.repository.UserRepository;
import com.netzwerk.vocab.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-28T09:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDateTime NOW = LocalDateTime.now(FIXED_CLOCK);

    private static final String TEST_JWT_SECRET =
            "bmV0endlcmstYTEtdGVzdC1qd3Qtc2VjcmV0LWtleS1vbmx5LWZvci1qdW5pdC10ZXN0cw==";

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private GoogleTokenVerifier googleTokenVerifier;

    private JwtService jwtService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(TEST_JWT_SECRET, 7L, FIXED_CLOCK);
        authService = new AuthService(FIXED_CLOCK, userRepository, passwordEncoder, jwtService, googleTokenVerifier);
    }

    @Test
    void registerValidNormalizesEmailSetsLocalProviderAndReturnsTokenWithoutInviteCode() {
        when(userRepository.existsByEmailIgnoreCase("alice@example.com")).thenReturn(false);
        when(userRepository.existsByUsernameIgnoreCase("alice")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("$2a$encoded");
        when(userRepository.save(any(AppUser.class))).thenAnswer(inv -> {
            AppUser u = inv.getArgument(0);
            u.setId(7L);
            return u;
        });

        AuthResponse response = authService.register(
                new RegisterRequest("  Alice@Example.COM  ", "  Alice  ", "password123")
        );

        assertThat(response.token()).isNotBlank();
        assertThat(jwtService.parseUserId(response.token())).isEqualTo(7L);
        assertThat(response.user().id()).isEqualTo(7L);
        assertThat(response.user().email()).isEqualTo("alice@example.com");
        assertThat(response.user().displayName()).isEqualTo("Alice");
        assertThat(response.user().username()).isEqualTo("alice");
        assertThat(response.user().hasPassword()).isTrue();

        ArgumentCaptor<AppUser> captor = ArgumentCaptor.forClass(AppUser.class);
        verify(userRepository).save(captor.capture());
        assertThat(captor.getValue().getEmail()).isEqualTo("alice@example.com");
        assertThat(captor.getValue().getDisplayName()).isEqualTo("Alice");
        assertThat(captor.getValue().getUsername()).isEqualTo("alice");
        assertThat(captor.getValue().getPasswordHash()).isEqualTo("$2a$encoded");
        assertThat(captor.getValue().getAuthProvider()).isEqualTo("LOCAL");
        assertThat(captor.getValue().getCreatedAt()).isEqualTo(NOW);
    }

    @Test
    void registerWithDuplicateEmailThrowsDuplicateWordException() {
        when(userRepository.existsByEmailIgnoreCase("alice@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(
                new RegisterRequest("  ALICE@example.com ", "Alice", "password123")
        )).isInstanceOf(DuplicateWordException.class);

        verify(userRepository, never()).save(any());
    }

    @Test
    void loginValidReturnsTokenAndNormalizedEmailUser() {
        AppUser user = new AppUser("alice@example.com", "Alice", "$2a$hash", NOW);
        user.setId(1L);
        user.setUsername("alice");
        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password123", "$2a$hash")).thenReturn(true);

        AuthResponse response = authService.login(new LoginRequest("  ALICE@Example.COM ", "password123"));

        assertThat(response.token()).isNotBlank();
        assertThat(jwtService.parseUserId(response.token())).isEqualTo(1L);
        assertThat(response.user()).isEqualTo(
                new AuthUserResponse(1L, "alice@example.com", "Alice", "alice", "LOCAL", true, NOW)
        );
    }

    @Test
    void loginWithGoogleOnlyNullPasswordThrowsClearBadCredentials() {
        AppUser googleUser = new AppUser("g@example.com", "Gina", null, NOW);
        googleUser.setId(5L);
        googleUser.setAuthProvider("GOOGLE");
        googleUser.setGoogleSub("google-sub-123");
        when(userRepository.findByEmailIgnoreCase("g@example.com")).thenReturn(Optional.of(googleUser));

        assertThatThrownBy(() -> authService.login(new LoginRequest("g@example.com", "anything123")))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("Google Sign-In");

        verify(passwordEncoder, never()).matches(any(), any());
    }

    @Test
    void loginWithWrongPasswordOrUnknownEmailThrowsBadCredentials() {
        AppUser user = new AppUser("alice@example.com", "Alice", "$2a$hash", NOW);
        user.setId(1L);
        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrong", "$2a$hash")).thenReturn(false);

        assertThatThrownBy(() -> authService.login(new LoginRequest("alice@example.com", "wrong")))
                .isInstanceOf(BadCredentialsException.class);

        when(userRepository.findByEmailIgnoreCase("nobody@example.com")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> authService.login(new LoginRequest("nobody@example.com", "password123")))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void loginWithGoogleCreatesNewGoogleUser() {
        var identity = new GoogleTokenVerifier.GoogleIdentity("sub-new", "newg@example.com", "New User");
        when(googleTokenVerifier.verify("valid-id-token")).thenReturn(identity);
        when(userRepository.findByGoogleSub("sub-new")).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("newg@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(AppUser.class))).thenAnswer(inv -> {
            AppUser u = inv.getArgument(0);
            u.setId(11L);
            return u;
        });

        AuthResponse response = authService.loginWithGoogle(new GoogleAuthRequest("valid-id-token"));

        assertThat(jwtService.parseUserId(response.token())).isEqualTo(11L);
        assertThat(response.user().email()).isEqualTo("newg@example.com");

        ArgumentCaptor<AppUser> captor = ArgumentCaptor.forClass(AppUser.class);
        verify(userRepository).save(captor.capture());
        assertThat(captor.getValue().getAuthProvider()).isEqualTo("GOOGLE");
        assertThat(captor.getValue().getPasswordHash()).isNull();
        assertThat(captor.getValue().getGoogleSub()).isEqualTo("sub-new");
    }

    @Test
    void loginWithGoogleLinksExistingLocalUserAndUpgradesToBoth() {
        AppUser existingLocal = new AppUser("alice@example.com", "Alice", "$2a$hash", NOW.minusDays(2));
        existingLocal.setId(2L);
        existingLocal.setAuthProvider("LOCAL");

        var identity = new GoogleTokenVerifier.GoogleIdentity("sub-alice", "alice@example.com", "Alice G");
        when(googleTokenVerifier.verify("id-token-alice")).thenReturn(identity);
        when(userRepository.findByGoogleSub("sub-alice")).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(existingLocal));
        when(userRepository.save(any(AppUser.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse response = authService.loginWithGoogle(new GoogleAuthRequest("id-token-alice"));

        assertThat(jwtService.parseUserId(response.token())).isEqualTo(2L);
        assertThat(existingLocal.getGoogleSub()).isEqualTo("sub-alice");
        assertThat(existingLocal.getAuthProvider()).isEqualTo("BOTH");
        verify(userRepository).save(existingLocal);
    }

    @Test
    void loginWithGoogleReturnsExistingGoogleSubUserWithoutSaving() {
        AppUser existingGoogle = new AppUser("bob@example.com", "Bob", null, NOW.minusDays(5));
        existingGoogle.setId(3L);
        existingGoogle.setUsername("bob");
        existingGoogle.setAuthProvider("GOOGLE");
        existingGoogle.setGoogleSub("sub-bob");

        var identity = new GoogleTokenVerifier.GoogleIdentity("sub-bob", "bob@example.com", "Bob");
        when(googleTokenVerifier.verify("id-token-bob")).thenReturn(identity);
        when(userRepository.findByGoogleSub("sub-bob")).thenReturn(Optional.of(existingGoogle));

        AuthResponse response = authService.loginWithGoogle(new GoogleAuthRequest("id-token-bob"));

        assertThat(jwtService.parseUserId(response.token())).isEqualTo(3L);
        assertThat(response.user()).isEqualTo(
                new AuthUserResponse(3L, "bob@example.com", "Bob", "bob", "GOOGLE", false, NOW.minusDays(5))
        );
        verify(userRepository, never()).save(any());
    }

    @Test
    void meReturnsUserWhenFoundAndThrowsResourceNotFoundWhenMissing() {
        AppUser user = new AppUser("alice@example.com", "Alice", "$2a$hash", NOW);
        user.setId(42L);
        user.setUsername("alice");
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        when(userRepository.findById(99L)).thenReturn(Optional.empty());

        assertThat(authService.me(42L)).isEqualTo(
                new AuthUserResponse(42L, "alice@example.com", "Alice", "alice", "LOCAL", true, NOW)
        );
        assertThatThrownBy(() -> authService.me(99L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void updateProfileUpdatesDisplayNameAndNormalizesUsername() {
        AppUser user = new AppUser("alice@example.com", "Alice", "$2a$hash", NOW);
        user.setId(10L);
        user.setUsername("alice");
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(userRepository.existsByUsernameIgnoreCaseAndIdNot("alice_de", 10L)).thenReturn(false);
        when(userRepository.save(any(AppUser.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthUserResponse updated = authService.updateProfile(
                10L,
                new UpdateProfileRequest("  Alice Meyer  ", "  Alice_DE ")
        );

        assertThat(updated.displayName()).isEqualTo("Alice Meyer");
        assertThat(updated.username()).isEqualTo("alice_de");
    }

    @Test
    void updateProfileRejectsDuplicateUsername() {
        AppUser user = new AppUser("alice@example.com", "Alice", "$2a$hash", NOW);
        user.setId(10L);
        user.setUsername("alice");
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(userRepository.existsByUsernameIgnoreCaseAndIdNot("samridh", 10L)).thenReturn(true);

        assertThatThrownBy(() -> authService.updateProfile(
                10L,
                new UpdateProfileRequest("Alice", "Samridh")
        )).isInstanceOf(DuplicateWordException.class);

        verify(userRepository, never()).save(any());
    }

    @Test
    void changePasswordVerifiesCurrentPasswordAndAllowsGoogleUserToSetPassword() {
        AppUser localUser = new AppUser("alice@example.com", "Alice", "$2a$old", NOW);
        localUser.setId(1L);
        localUser.setUsername("alice");
        when(userRepository.findById(1L)).thenReturn(Optional.of(localUser));
        when(passwordEncoder.matches("wrongpass", "$2a$old")).thenReturn(false);
        when(passwordEncoder.matches("oldpass123", "$2a$old")).thenReturn(true);
        when(passwordEncoder.encode("newpass123")).thenReturn("$2a$new");
        when(userRepository.save(any(AppUser.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThatThrownBy(() -> authService.changePassword(
                1L,
                new ChangePasswordRequest("wrongpass", "newpass123")
        )).isInstanceOf(BadRequestException.class);

        ChangePasswordResponse localRes = authService.changePassword(
                1L,
                new ChangePasswordRequest("oldpass123", "newpass123")
        );
        assertThat(localRes.user().hasPassword()).isTrue();
        assertThat(localUser.getPasswordHash()).isEqualTo("$2a$new");

        AppUser googleUser = new AppUser("g@example.com", "Gina", null, NOW);
        googleUser.setId(2L);
        googleUser.setUsername("gina");
        googleUser.setAuthProvider("GOOGLE");
        when(userRepository.findById(2L)).thenReturn(Optional.of(googleUser));
        when(passwordEncoder.encode("setpass123")).thenReturn("$2a$set");

        ChangePasswordResponse googleRes = authService.changePassword(
                2L,
                new ChangePasswordRequest(null, "setpass123")
        );
        assertThat(googleRes.user().hasPassword()).isTrue();
        assertThat(googleRes.user().authProvider()).isEqualTo("BOTH");
        assertThat(googleUser.getPasswordHash()).isEqualTo("$2a$set");
    }
}
