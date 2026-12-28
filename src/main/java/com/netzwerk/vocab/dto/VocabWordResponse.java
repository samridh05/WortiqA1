package com.netzwerk.vocab.dto;

import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record VocabWordResponse(
        Long id,
        Long chapterId,
        Integer chapterNumber,
        String chapterTitle,
        String germanWord,
        String article,
        String pluralForm,
        PartOfSpeech partOfSpeech,
        String verbForms,
        String englishMeaning,
        String exampleDe,
        String exampleEn,
        boolean isLearned,
        LocalDate learnedDate,
        int correctCount,
        int incorrectCount,
        LocalDateTime lastPracticedAt,
        boolean isCustom,
        double easeFactor,
        int intervalDays,
        int repetitions,
        LocalDate nextReviewDate
) {

    public static final double DEFAULT_EASE_FACTOR = 2.5;

    public static VocabWordResponse from(VocabWord word, UserWordProgress progress) {
        Chapter chapter = word.getChapter();
        boolean learned = progress != null && progress.isLearned();
        LocalDate learnedDate = progress != null ? progress.getLearnedDate() : null;
        int correctCount = progress != null ? progress.getCorrectCount() : 0;
        int incorrectCount = progress != null ? progress.getIncorrectCount() : 0;
        LocalDateTime lastPracticedAt = progress != null ? progress.getLastPracticedAt() : null;
        double easeFactor = progress != null ? progress.getEaseFactor() : DEFAULT_EASE_FACTOR;
        int intervalDays = progress != null ? progress.getIntervalDays() : 0;
        int repetitions = progress != null ? progress.getRepetitions() : 0;
        LocalDate nextReviewDate = progress != null ? progress.getNextReviewDate() : null;

        return new VocabWordResponse(
                word.getId(),
                chapter.getId(),
                chapter.getChapterNumber(),
                chapter.getTitle(),
                word.getGermanWord(),
                word.getArticle(),
                word.getPluralForm(),
                word.getPartOfSpeech(),
                word.getVerbForms(),
                word.getEnglishMeaning(),
                word.getExampleDe(),
                word.getExampleEn(),
                learned,
                learnedDate,
                correctCount,
                incorrectCount,
                lastPracticedAt,
                word.isCustom(),
                easeFactor,
                intervalDays,
                repetitions,
                nextReviewDate
        );
    }

    public static VocabWordResponse from(UserWordProgress progress) {
        return from(progress.getWord(), progress);
    }
}
