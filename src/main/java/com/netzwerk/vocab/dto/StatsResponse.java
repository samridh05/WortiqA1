package com.netzwerk.vocab.dto;

public record StatsResponse(
        long totalWords,
        long totalLearned,
        long learnedToday,
        long learnedYesterdayCount,
        long dueToday,
        long totalAttempts,
        long correctAttempts,
        double accuracyPercent
) {
}
