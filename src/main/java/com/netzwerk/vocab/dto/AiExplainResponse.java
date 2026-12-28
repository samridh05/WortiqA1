package com.netzwerk.vocab.dto;

public record AiExplainResponse(
        String explanation,
        int remainingDailyQuota
) {
}
