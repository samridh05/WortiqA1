package com.netzwerk.vocab.dto;

public record PracticeSubmitResponse(
        boolean correct,
        String correctAnswer,
        VocabWordResponse word
) {
}
