package com.netzwerk.vocab.dto;

import com.netzwerk.vocab.entity.PartOfSpeech;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateWordRequest(
        @NotNull(message = "chapterNumber is required")
        Integer chapterNumber,

        @NotBlank(message = "germanWord is required")
        @Size(max = 255)
        String germanWord,

        @Size(max = 255)
        String article,

        @Size(max = 255)
        String pluralForm,

        @NotNull(message = "partOfSpeech is required")
        PartOfSpeech partOfSpeech,

        @Size(max = 255)
        String verbForms,

        @NotBlank(message = "englishMeaning is required")
        @Size(max = 500)
        String englishMeaning,

        @Size(max = 500)
        String exampleDe,

        @Size(max = 500)
        String exampleEn
) {
}
