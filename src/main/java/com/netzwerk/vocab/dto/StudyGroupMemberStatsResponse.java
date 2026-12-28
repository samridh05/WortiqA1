package com.netzwerk.vocab.dto;

public record StudyGroupMemberStatsResponse(
        Long userId,
        String displayName,
        long totalLearned,
        long learnedToday,
        long dueToday,
        long totalAttempts,
        long correctAttempts,
        double accuracyPercent
) {
}
