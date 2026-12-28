package com.netzwerk.vocab.dto;

import com.netzwerk.vocab.entity.AppUser;

import java.time.LocalDateTime;

public record AuthUserResponse(
        Long id,
        String email,
        String displayName,
        String username,
        String authProvider,
        boolean hasPassword,
        LocalDateTime createdAt
) {

    public static AuthUserResponse from(AppUser user) {
        boolean hasPassword = user.getPasswordHash() != null && !user.getPasswordHash().isBlank();
        return new AuthUserResponse(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getUsername(),
                user.getAuthProvider(),
                hasPassword,
                user.getCreatedAt()
        );
    }
}
