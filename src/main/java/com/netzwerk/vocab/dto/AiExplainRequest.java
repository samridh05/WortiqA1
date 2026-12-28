package com.netzwerk.vocab.dto;

import com.netzwerk.vocab.entity.QuestionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record AiExplainRequest(
        @NotNull(message = "wordId is required")
        Long wordId,

        @NotNull(message = "questionType is required")
        QuestionType questionType,

        @NotBlank(message = "selectedAnswer is required")
        String selectedAnswer,

        @NotBlank(message = "correctAnswer is required")
        String correctAnswer
) {
}
