package com.netzwerk.vocab.dto;

import com.netzwerk.vocab.entity.AppUser;

public record AuthUserResponse(
        Long id,
        String email,
        String displayName
) {

    public static AuthUserResponse from(AppUser user) {
        return new AuthUserResponse(user.getId(), user.getEmail(), user.getDisplayName());
    }
}
