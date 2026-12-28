package com.netzwerk.vocab.dto;

public record ChangePasswordResponse(
        String message,
        AuthUserResponse user
) {
}
