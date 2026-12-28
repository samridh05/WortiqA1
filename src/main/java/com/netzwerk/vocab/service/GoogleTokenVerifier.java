package com.netzwerk.vocab.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

@Service
public class GoogleTokenVerifier {

    public record GoogleIdentity(String sub, String email, String displayName) {
    }

    private static final String TOKEN_INFO_URL = "https://oauth2.googleapis.com/tokeninfo?id_token=";
    private static final Duration TIMEOUT = Duration.ofSeconds(5);
    private static final int MAX_DISPLAY_NAME_LENGTH = 100;
    private static final String INVALID_TOKEN_MESSAGE = "Invalid Google sign-in token.";

    private final String expectedClientId;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final HttpClient httpClient;

    public GoogleTokenVerifier(
            @Value("${app.google.client-id:}") String expectedClientId,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        this.expectedClientId = expectedClientId == null ? "" : expectedClientId.trim();
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                .build();
    }

    public GoogleIdentity verify(String idToken) {
        if (expectedClientId.isBlank()) {
            throw new BadCredentialsException("Google Sign-In is not configured on this server.");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE);
        }

        String encoded = URLEncoder.encode(idToken.trim(), StandardCharsets.UTF_8);
        URI uri = URI.create(TOKEN_INFO_URL + encoded);

        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(TIMEOUT)
                .GET()
                .build();

        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE, ex);
        } catch (IOException ex) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE, ex);
        }

        if (response.statusCode() != 200) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE);
        }

        JsonNode body;
        try {
            body = objectMapper.readTree(response.body());
        } catch (IOException ex) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE, ex);
        }

        String aud = readText(body, "aud");
        if (!expectedClientId.equals(aud)) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE);
        }

        if (!isEmailVerified(body.get("email_verified"))) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE);
        }

        long expSeconds = readLong(body.get("exp"));
        if (expSeconds <= 0 || !Instant.ofEpochSecond(expSeconds).isAfter(clock.instant())) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE);
        }

        String sub = readText(body, "sub");
        String email = readText(body, "email");
        if (sub.isBlank() || email.isBlank()) {
            throw new BadCredentialsException(INVALID_TOKEN_MESSAGE);
        }

        String normalizedEmail = email.toLowerCase(Locale.ROOT);
        String name = readText(body, "name");
        if (name.isBlank()) {
            int atIndex = normalizedEmail.indexOf('@');
            name = atIndex > 0 ? normalizedEmail.substring(0, atIndex) : normalizedEmail;
        }
        if (name.length() > MAX_DISPLAY_NAME_LENGTH) {
            name = name.substring(0, MAX_DISPLAY_NAME_LENGTH);
        }

        return new GoogleIdentity(sub, normalizedEmail, name);
    }

    private String readText(JsonNode node, String field) {
        if (node == null || !node.hasNonNull(field)) {
            return "";
        }
        return node.get(field).asText("").trim();
    }

    private boolean isEmailVerified(JsonNode node) {
        if (node == null || node.isNull()) {
            return false;
        }
        if (node.isBoolean()) {
            return node.asBoolean(false);
        }
        return "true".equalsIgnoreCase(node.asText("").trim());
    }

    private long readLong(JsonNode node) {
        if (node == null || node.isNull()) {
            return -1L;
        }
        if (node.isNumber()) {
            return node.asLong(-1L);
        }
        try {
            return Long.parseLong(node.asText("").trim());
        } catch (NumberFormatException ex) {
            return -1L;
        }
    }
}
