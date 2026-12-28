package com.netzwerk.vocab.service;

import com.netzwerk.vocab.entity.UserWordProgress;

import java.time.LocalDate;

public final class Sm2Scheduler {

    public static final double DEFAULT_EASE_FACTOR = 2.5;
    public static final double MIN_EASE_FACTOR = 1.3;
    private static final double INCORRECT_EASE_PENALTY = 0.54;

    private Sm2Scheduler() {
    }

    public static void markLearned(UserWordProgress progress, LocalDate today) {
        if (!progress.isLearned()) {
            progress.setLearned(true);
            progress.setLearnedDate(today);
            progress.setEaseFactor(DEFAULT_EASE_FACTOR);
            progress.setIntervalDays(0);
            progress.setRepetitions(0);
            progress.setNextReviewDate(today.plusDays(1));
        }
    }

    public static void markUnlearned(UserWordProgress progress) {
        progress.setLearned(false);
        progress.setLearnedDate(null);
        progress.setEaseFactor(DEFAULT_EASE_FACTOR);
        progress.setIntervalDays(0);
        progress.setRepetitions(0);
        progress.setNextReviewDate(null);
    }

    public static void applyReview(UserWordProgress progress, boolean isCorrect, LocalDate today) {
        if (isCorrect) {
            int repetitions = progress.getRepetitions();
            int nextInterval;
            if (repetitions == 0) {
                nextInterval = 1;
            } else if (repetitions == 1) {
                nextInterval = 6;
            } else {
                nextInterval = Math.max(1, (int) Math.round(progress.getIntervalDays() * progress.getEaseFactor()));
            }
            progress.setIntervalDays(nextInterval);
            progress.setRepetitions(repetitions + 1);
            progress.setEaseFactor(Math.max(MIN_EASE_FACTOR, progress.getEaseFactor()));
            progress.setNextReviewDate(today.plusDays(nextInterval));
        } else {
            progress.setRepetitions(0);
            progress.setIntervalDays(1);
            double updatedEase = Math.round((progress.getEaseFactor() - INCORRECT_EASE_PENALTY) * 100.0) / 100.0;
            progress.setEaseFactor(Math.max(MIN_EASE_FACTOR, updatedEase));
            progress.setNextReviewDate(today.plusDays(1));
        }
    }
}
