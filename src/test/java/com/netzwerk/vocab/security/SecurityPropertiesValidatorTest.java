package com.netzwerk.vocab.security;

import org.junit.jupiter.api.Test;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SecurityPropertiesValidatorTest {

    private static final String VALID_SECRET =
            Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes());

    @Test
    void validatePassesWithStrongJwtSecretWithoutInviteCode() {
        SecurityPropertiesValidator validator = new SecurityPropertiesValidator(VALID_SECRET);
        assertThatCode(validator::validate).doesNotThrowAnyException();
    }

    @Test
    void validateStillRejectsMissingDevDefaultInvalidOrShortJwtSecret() {
        assertThatThrownBy(() -> new SecurityPropertiesValidator("").validate())
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new SecurityPropertiesValidator(SecurityPropertiesValidator.DEV_DEFAULT_JWT_SECRET).validate())
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new SecurityPropertiesValidator("not-valid-base64!!!").validate())
                .isInstanceOf(IllegalStateException.class);
        String shortSecret = Base64.getEncoder().encodeToString("short-secret".getBytes());
        assertThatThrownBy(() -> new SecurityPropertiesValidator(shortSecret).validate())
                .isInstanceOf(IllegalStateException.class);
    }
}
