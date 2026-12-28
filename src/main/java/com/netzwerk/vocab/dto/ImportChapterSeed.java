package com.netzwerk.vocab.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record ImportChapterSeed(
        @NotNull(message = "chapterNumber is required")
        Integer chapterNumber,

        String sublevel,

        String title,

        String topicSummary,

        @NotNull(message = "words is required")
        @Valid
        List<ImportWordItem> words
) {
}
