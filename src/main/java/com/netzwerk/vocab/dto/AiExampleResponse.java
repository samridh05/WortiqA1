package com.netzwerk.vocab.dto;

public record AiExampleResponse(
        Long wordId,
        String exampleDe,
        String exampleEn,
        boolean cached,
        int remainingDailyQuota
) {
}
