package com.netzwerk.vocab.security;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.util.Base64;

@Component
@Profile("prod")
public class SecurityPropertiesValidator {

    static final String DEV_DEFAULT_JWT_SECRET =
            "bmV0endlcmstYTEtZGV2LWp3dC1zZWNyZXQta2V5LWNoYW5nZS1pbi1wcm9kLTI1Ng==";

    private final String jwtSecret;

    public SecurityPropertiesValidator(@Value("${app.jwt.secret:}") String jwtSecret) {
        this.jwtSecret = jwtSecret;
    }

    @PostConstruct
    public void validate() {
        if (jwtSecret == null || jwtSecret.isBlank()) {
            throw new IllegalStateException("app.jwt.secret (JWT_SECRET) must be configured in prod profile");
        }
        String trimmedSecret = jwtSecret.trim();
        if (DEV_DEFAULT_JWT_SECRET.equals(trimmedSecret)) {
            throw new IllegalStateException("app.jwt.secret (JWT_SECRET) must not use the dev default in prod profile");
        }
        byte[] decoded;
        try {
            decoded = Base64.getDecoder().decode(trimmedSecret);
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("app.jwt.secret (JWT_SECRET) must be valid Base64", ex);
        }
        if (decoded.length < 32) {
            throw new IllegalStateException(
                    "app.jwt.secret (JWT_SECRET) must decode to at least 32 bytes (256 bits) for HS256"
            );
        }
    }
}
