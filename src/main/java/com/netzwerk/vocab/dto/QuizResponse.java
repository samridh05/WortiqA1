package com.netzwerk.vocab.dto;

import java.util.List;

public record QuizResponse(
        List<QuizQuestionResponse> questions,
        int totalAvailable,
        String emptyReason
) {
}
