package com.netzwerk.vocab.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank(message = "displayName is required")
        @Size(min = 2, max = 40, message = "displayName must be between 2 and 40 characters")
        String displayName,

        @NotBlank(message = "username is required")
        @Pattern(
                regexp = "^\\s*[A-Za-z0-9_]{3,30}\\s*$",
                message = "username must be 3-30 letters, numbers, or underscores"
        )
        String username
) {
}
