package com.netzwerk.vocab.service;

import com.netzwerk.vocab.entity.UserWordProgress;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class Sm2SchedulerTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 27);

    @Test
    void markLearnedSetsInitialSm2FieldsAndIsIdempotent() {
        UserWordProgress progress = new UserWordProgress();
        progress.setEaseFactor(1.8);
        progress.setIntervalDays(6);
        progress.setRepetitions(2);

        Sm2Scheduler.markLearned(progress, TODAY);

        assertThat(progress.isLearned()).isTrue();
        assertThat(progress.getLearnedDate()).isEqualTo(TODAY);
        assertThat(progress.getEaseFactor()).isEqualTo(2.5);
        assertThat(progress.getIntervalDays()).isZero();
        assertThat(progress.getRepetitions()).isZero();
        assertThat(progress.getNextReviewDate()).isEqualTo(TODAY.plusDays(1));

        // Simulate subsequent review progress, then call markLearned again.
        LocalDate earlier = TODAY.minusDays(5);
        LocalDate futureReview = TODAY.plusDays(15);
        progress.setLearnedDate(earlier);
        progress.setEaseFactor(2.1);
        progress.setIntervalDays(15);
        progress.setRepetitions(3);
        progress.setNextReviewDate(futureReview);

        Sm2Scheduler.markLearned(progress, TODAY);

        assertThat(progress.isLearned()).isTrue();
        assertThat(progress.getLearnedDate()).isEqualTo(earlier);
        assertThat(progress.getEaseFactor()).isEqualTo(2.1);
        assertThat(progress.getIntervalDays()).isEqualTo(15);
        assertThat(progress.getRepetitions()).isEqualTo(3);
        assertThat(progress.getNextReviewDate()).isEqualTo(futureReview);
    }

    @Test
    void markUnlearnedClearsDatesAndResetsSm2Fields() {
        UserWordProgress progress = new UserWordProgress();
        progress.setLearned(true);
        progress.setLearnedDate(TODAY.minusDays(3));
        progress.setEaseFactor(1.96);
        progress.setIntervalDays(6);
        progress.setRepetitions(2);
        progress.setNextReviewDate(TODAY.plusDays(3));

        Sm2Scheduler.markUnlearned(progress);

        assertThat(progress.isLearned()).isFalse();
        assertThat(progress.getLearnedDate()).isNull();
        assertThat(progress.getNextReviewDate()).isNull();
        assertThat(progress.getEaseFactor()).isEqualTo(2.5);
        assertThat(progress.getIntervalDays()).isZero();
        assertThat(progress.getRepetitions()).isZero();
    }

    @Test
    void applyReviewCorrectFollowsSm2IntervalProgression() {
        UserWordProgress progress = new UserWordProgress();
        Sm2Scheduler.markLearned(progress, TODAY);

        // reps 0 -> 1 (1d)
        Sm2Scheduler.applyReview(progress, true, TODAY);
        assertThat(progress.getRepetitions()).isEqualTo(1);
        assertThat(progress.getIntervalDays()).isEqualTo(1);
        assertThat(progress.getEaseFactor()).isEqualTo(2.5);
        assertThat(progress.getNextReviewDate()).isEqualTo(TODAY.plusDays(1));

        // reps 1 -> 2 (6d)
        LocalDate day1 = TODAY.plusDays(1);
        Sm2Scheduler.applyReview(progress, true, day1);
        assertThat(progress.getRepetitions()).isEqualTo(2);
        assertThat(progress.getIntervalDays()).isEqualTo(6);
        assertThat(progress.getEaseFactor()).isEqualTo(2.5);
        assertThat(progress.getNextReviewDate()).isEqualTo(day1.plusDays(6));

        // reps 2 -> 3 (round(6 * 2.5) = 15d)
        LocalDate day7 = day1.plusDays(6);
        Sm2Scheduler.applyReview(progress, true, day7);
        assertThat(progress.getRepetitions()).isEqualTo(3);
        assertThat(progress.getIntervalDays()).isEqualTo(15);
        assertThat(progress.getEaseFactor()).isEqualTo(2.5);
        assertThat(progress.getNextReviewDate()).isEqualTo(day7.plusDays(15));
    }

    @Test
    void applyReviewCorrectEnforcesEaseFloor() {
        UserWordProgress progress = new UserWordProgress();
        progress.setLearned(true);
        progress.setRepetitions(2);
        progress.setIntervalDays(6);
        progress.setEaseFactor(1.1);

        Sm2Scheduler.applyReview(progress, true, TODAY);

        assertThat(progress.getEaseFactor()).isEqualTo(1.3);
        assertThat(progress.getRepetitions()).isEqualTo(3);
        assertThat(progress.getIntervalDays()).isEqualTo(7);
        assertThat(progress.getNextReviewDate()).isEqualTo(TODAY.plusDays(7));
    }

    @Test
    void applyReviewIncorrectResetsRepetitionsIntervalAndClampsEaseAtFloor() {
        UserWordProgress progress = new UserWordProgress();
        progress.setLearned(true);
        progress.setRepetitions(3);
        progress.setIntervalDays(15);
        progress.setEaseFactor(2.5);

        Sm2Scheduler.applyReview(progress, false, TODAY);
        assertThat(progress.getRepetitions()).isZero();
        assertThat(progress.getIntervalDays()).isEqualTo(1);
        assertThat(progress.getEaseFactor()).isCloseTo(1.96, within(0.0001));
        assertThat(progress.getNextReviewDate()).isEqualTo(TODAY.plusDays(1));

        // Second miss: 1.96 - 0.54 = 1.42
        Sm2Scheduler.applyReview(progress, false, TODAY);
        assertThat(progress.getEaseFactor()).isCloseTo(1.42, within(0.0001));

        // Third miss: 1.42 - 0.54 = 0.88 -> clamped at 1.3
        Sm2Scheduler.applyReview(progress, false, TODAY);
        assertThat(progress.getRepetitions()).isZero();
        assertThat(progress.getIntervalDays()).isEqualTo(1);
        assertThat(progress.getEaseFactor()).isEqualTo(1.3);
        assertThat(progress.getNextReviewDate()).isEqualTo(TODAY.plusDays(1));
    }
}
