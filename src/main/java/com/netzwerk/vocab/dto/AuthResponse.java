package com.netzwerk.vocab.dto;

public record AuthResponse(
        String token,
        AuthUserResponse user
) {
}
