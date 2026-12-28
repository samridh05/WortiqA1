package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.PracticeSubmitRequest;
import com.netzwerk.vocab.dto.PracticeSubmitResponse;
import com.netzwerk.vocab.dto.QuizQuestionResponse;
import com.netzwerk.vocab.dto.QuizResponse;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.PracticeAttempt;
import com.netzwerk.vocab.entity.QuestionType;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.exception.BadRequestException;
import com.netzwerk.vocab.exception.ResourceNotFoundException;
import com.netzwerk.vocab.repository.PracticeAttemptRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PracticeServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-27T10:30:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.now(FIXED_CLOCK);
    private static final LocalDate YESTERDAY = TODAY.minusDays(1);
    private static final LocalDateTime NOW = LocalDateTime.now(FIXED_CLOCK);
    private static final Long USER_ID = 100L;

    @Mock
    private VocabWordRepository vocabWordRepository;

    @Mock
    private UserWordProgressRepository userWordProgressRepository;

    @Mock
    private PracticeAttemptRepository practiceAttemptRepository;

    private CurrentUserService currentUserService;

    private PracticeService practiceService;
    private Chapter chapter1;
    private AppUser user;

    @BeforeEach
    void setUp() {
        chapter1 = new Chapter(1, "A1.1", "Guten Tag", "Greetings");
        chapter1.setId(1L);
        user = new AppUser("user@example.com", "Learner", "hash", NOW);
        user.setId(USER_ID);
        currentUserService = new CurrentUserService(null) {
            @Override
            public Long getCurrentUserId() {
                return USER_ID;
            }

            @Override
            public AppUser getCurrentUser() {
                return user;
            }
        };
        practiceService = new PracticeService(
                vocabWordRepository,
                userWordProgressRepository,
                practiceAttemptRepository,
                currentUserService,
                FIXED_CLOCK,
                new Random(42L)
        );
    }

    @Test
    void generateQuizAllUsesLearnedOnlyQueryAndExcludesUnlearnedWords() {
        VocabWord learnedWord = noun(1L, "Tisch", "der", "¨-e", "table");
        UserWordProgress progress = learnedProgress(learnedWord, YESTERDAY);
        when(userWordProgressRepository.findLearnedAll(USER_ID)).thenReturn(List.of(progress));
        when(vocabWordRepository.findDistractorSample(any(Pageable.class))).thenReturn(List.of(learnedWord));

        QuizResponse response = practiceService.generateQuiz("ALL", null, "DE_TO_EN", 10);

        assertThat(response.emptyReason()).isNull();
        assertThat(response.totalAvailable()).isEqualTo(1);
        assertThat(response.questions()).hasSize(1);
        assertThat(response.questions().get(0).wordId()).isEqualTo(1L);
        verify(userWordProgressRepository).findLearnedAll(USER_ID);
        verify(vocabWordRepository, never()).findAllWithChapter();
    }

    @Test
    void generateQuizYesterdayUsesFixedClockYesterdayDateAndChapterFilter() {
        VocabWord yesterdayWord = noun(10L, "Buch", "das", "¨-er", "book");
        UserWordProgress progress = learnedProgress(yesterdayWord, YESTERDAY);
        when(userWordProgressRepository.findLearnedByDateAndChapters(USER_ID, YESTERDAY, List.of(1)))
                .thenReturn(List.of(progress));
        when(vocabWordRepository.findDistractorSample(any(Pageable.class))).thenReturn(List.of(yesterdayWord));

        QuizResponse response = practiceService.generateQuiz("YESTERDAY", List.of(1), "DE_TO_EN", 5);

        assertThat(response.totalAvailable()).isEqualTo(1);
        assertThat(response.questions()).hasSize(1);
        assertThat(response.questions().get(0).wordId()).isEqualTo(10L);
        verify(userWordProgressRepository).findLearnedByDateAndChapters(USER_ID, YESTERDAY, List.of(1));
        verify(userWordProgressRepository, never()).findLearnedAll(any());
        verify(userWordProgressRepository, never()).findLearnedByChapters(any(), any());
    }

    @Test
    void generateQuizAllEmptyReturnsNoLearnedWordsReason() {
        when(userWordProgressRepository.findLearnedAll(USER_ID)).thenReturn(List.of());

        QuizResponse response = practiceService.generateQuiz("ALL", null, "MIXED", 10);

        assertThat(response.questions()).isEmpty();
        assertThat(response.totalAvailable()).isZero();
        assertThat(response.emptyReason()).isEqualTo("NO_LEARNED_WORDS");
    }

    @Test
    void generateQuizYesterdayEmptyReturnsNoWordsYesterdayReason() {
        when(userWordProgressRepository.findLearnedByDate(USER_ID, YESTERDAY)).thenReturn(List.of());

        QuizResponse response = practiceService.generateQuiz("YESTERDAY", null, "MIXED", 10);

        assertThat(response.questions()).isEmpty();
        assertThat(response.totalAvailable()).isZero();
        assertThat(response.emptyReason()).isEqualTo("NO_WORDS_YESTERDAY");
    }

    @Test
    void generateQuizDueEmptyReturnsNoDueWordsReason() {
        when(userWordProgressRepository.findDue(USER_ID, TODAY)).thenReturn(List.of());

        QuizResponse response = practiceService.generateQuiz("DUE", null, "MIXED", 10);

        assertThat(response.questions()).isEmpty();
        assertThat(response.totalAvailable()).isZero();
        assertThat(response.emptyReason()).isEqualTo("NO_DUE_WORDS");
        verify(userWordProgressRepository).findDue(USER_ID, TODAY);
    }

    @Test
    void generateQuizDueUsesChapterFilterWhenProvided() {
        VocabWord dueWord = noun(20L, "Lampe", "die", "-n", "lamp");
        UserWordProgress progress = learnedProgress(dueWord, YESTERDAY);
        progress.setNextReviewDate(TODAY);
        when(userWordProgressRepository.findDueByChapters(USER_ID, TODAY, List.of(1, 2)))
                .thenReturn(List.of(progress));
        when(vocabWordRepository.findDistractorSample(any(Pageable.class))).thenReturn(List.of(dueWord));

        QuizResponse response = practiceService.generateQuiz("DUE", List.of(1, 2), "DE_TO_EN", 5);

        assertThat(response.emptyReason()).isNull();
        assertThat(response.totalAvailable()).isEqualTo(1);
        assertThat(response.questions().get(0).wordId()).isEqualTo(20L);
        verify(userWordProgressRepository).findDueByChapters(USER_ID, TODAY, List.of(1, 2));
    }

    @Test
    void generateQuizNormalizesNullAndDuplicateChapterNumbers() {
        VocabWord learnedWord = noun(21L, "Stuhl", "der", "¨-e", "chair");
        when(userWordProgressRepository.findLearnedByChapters(USER_ID, List.of(1, 2)))
                .thenReturn(List.of(learnedProgress(learnedWord, YESTERDAY)));
        when(vocabWordRepository.findDistractorSample(any(Pageable.class))).thenReturn(List.of(learnedWord));

        QuizResponse response = practiceService.generateQuiz(
                "ALL",
                java.util.Arrays.asList(1, null, 2, 1),
                "DE_TO_EN",
                5
        );

        assertThat(response.totalAvailable()).isEqualTo(1);
        verify(userWordProgressRepository).findLearnedByChapters(USER_ID, List.of(1, 2));
    }

    @Test
    void generateQuizWeakEmptyReturnsNoWeakWordsReason() {
        when(userWordProgressRepository.findWeak(USER_ID)).thenReturn(List.of());

        QuizResponse response = practiceService.generateQuiz("WEAK", null, "MIXED", 10);

        assertThat(response.questions()).isEmpty();
        assertThat(response.totalAvailable()).isZero();
        assertThat(response.emptyReason()).isEqualTo("NO_WEAK_WORDS");
        verify(userWordProgressRepository).findWeak(USER_ID);
    }

    @Test
    void generateQuizWeakPreservesRepositoryOrderBeforeSlicingToLimit() {
        // Run with multiple seeds to guarantee no shuffle happens before slicing.
        VocabWord w1 = noun(1L, "Eins", "das", null, "one");
        VocabWord w2 = noun(2L, "Zwei", "das", null, "two");
        VocabWord w3 = noun(3L, "Drei", "das", null, "three");
        VocabWord w4 = noun(4L, "Vier", "das", null, "four");
        VocabWord w5 = noun(5L, "Fünf", "das", null, "five");
        List<UserWordProgress> repoOrdered = List.of(
                learnedProgress(w1, YESTERDAY),
                learnedProgress(w2, YESTERDAY),
                learnedProgress(w3, YESTERDAY),
                learnedProgress(w4, YESTERDAY),
                learnedProgress(w5, YESTERDAY)
        );

        when(userWordProgressRepository.findWeak(USER_ID)).thenReturn(repoOrdered);
        when(vocabWordRepository.findDistractorSample(any(Pageable.class)))
                .thenReturn(List.of(w1, w2, w3, w4, w5));

        for (long seed = 0; seed < 5; seed++) {
            PracticeService seeded = new PracticeService(
                    vocabWordRepository,
                    userWordProgressRepository,
                    practiceAttemptRepository,
                    currentUserService,
                    FIXED_CLOCK,
                    new Random(seed)
            );
            QuizResponse response = seeded.generateQuiz("WEAK", null, "DE_TO_EN", 3);
            assertThat(response.totalAvailable()).isEqualTo(5);
            assertThat(response.questions())
                    .extracting(QuizQuestionResponse::wordId)
                    .containsExactly(1L, 2L, 3L);
        }
    }

    @Test
    void generateQuizYesterdayArticleFilteringOutAllReturnsNoWordsYesterday() {
        VocabWord pluralOnly = noun(1L, "Leute", "die", "(Pl.)", "people");
        VocabWord dualArticle = noun(2L, "Joghurt", "der/das", "-s", "yogurt");
        VocabWord verb = word(3L, "gehen", null, null, PartOfSpeech.VERB, "to go");
        when(userWordProgressRepository.findLearnedByDate(USER_ID, YESTERDAY)).thenReturn(List.of(
                learnedProgress(pluralOnly, YESTERDAY),
                learnedProgress(dualArticle, YESTERDAY),
                learnedProgress(verb, YESTERDAY)
        ));

        QuizResponse response = practiceService.generateQuiz("YESTERDAY", null, "ARTICLE", 10);

        assertThat(response.questions()).isEmpty();
        assertThat(response.totalAvailable()).isZero();
        assertThat(response.emptyReason()).isEqualTo("NO_WORDS_YESTERDAY");
        verify(vocabWordRepository, never()).findAllWithChapter();
        verify(vocabWordRepository, never()).findDistractorSample(any(Pageable.class));
    }

    @Test
    void isArticleEligibleStrictlyAllowsOnlySingleArticleSingularNouns() {
        assertThat(PracticeService.isArticleEligible(noun(1L, "Tisch", "der", "¨-e", "table"))).isTrue();
        assertThat(PracticeService.isArticleEligible(noun(2L, "Lampe", "die", "-n", "lamp"))).isTrue();
        assertThat(PracticeService.isArticleEligible(noun(3L, "Buch", "das", "¨-er", "book"))).isTrue();
        assertThat(PracticeService.isArticleEligible(noun(4L, "Leute", "die", "(Pl.)", "people"))).isFalse();
        assertThat(PracticeService.isArticleEligible(noun(5L, "Eltern", "die", " (pl.) ", "parents"))).isFalse();
        assertThat(PracticeService.isArticleEligible(noun(6L, "Joghurt", "der/das", "-s", "yogurt"))).isFalse();
        assertThat(PracticeService.isArticleEligible(noun(7L, "Band", "der/die", "-e", "band"))).isFalse();
        assertThat(PracticeService.isArticleEligible(noun(8L, "Teil", "die/das", "-e", "part"))).isFalse();
        assertThat(PracticeService.isArticleEligible(noun(9L, "Deutschland", null, null, "Germany"))).isFalse();
        assertThat(PracticeService.isArticleEligible(word(10L, "gut", null, null, PartOfSpeech.ADJECTIVE, "good"))).isFalse();
        assertThat(PracticeService.isArticleEligible(null)).isFalse();
    }

    @Test
    void generateQuizArticleOptionsAreDerDieDasAndPromptOmitsArticle() {
        VocabWord singular = noun(1L, "Tisch", "der", "¨-e", "table");
        VocabWord pluralOnly = noun(2L, "Leute", "die", "(Pl.)", "people");
        VocabWord dual = noun(3L, "Joghurt", "der/das", "-s", "yogurt");
        when(userWordProgressRepository.findLearnedAll(USER_ID)).thenReturn(List.of(
                learnedProgress(singular, TODAY),
                learnedProgress(pluralOnly, TODAY),
                learnedProgress(dual, TODAY)
        ));

        QuizResponse response = practiceService.generateQuiz("ALL", null, "ARTICLE", 10);

        assertThat(response.totalAvailable()).isEqualTo(1);
        QuizQuestionResponse question = response.questions().get(0);
        assertThat(question.wordId()).isEqualTo(1L);
        assertThat(question.questionType()).isEqualTo(QuestionType.ARTICLE);
        assertThat(question.prompt()).isEqualTo("Tisch");
        assertThat(question.options()).containsExactly("der", "die", "das");
    }

    @Test
    void deToEnAndEnToDePrependArticleForAllNounsWithNonNullArticle() {
        VocabWord derNoun = noun(1L, "Tisch", "der", "¨-e", "table");
        VocabWord dualNoun = noun(2L, "Joghurt", "der/das", "-s", "yogurt");
        VocabWord pluralNoun = noun(3L, "Leute", "die", "(Pl.)", "people");
        VocabWord articleLessNoun = noun(4L, "Deutschland", null, null, "Germany");

        assertThat(PracticeService.formatGermanDisplay(derNoun)).isEqualTo("der Tisch");
        assertThat(PracticeService.formatGermanDisplay(dualNoun)).isEqualTo("der/das Joghurt");
        assertThat(PracticeService.formatGermanDisplay(pluralNoun)).isEqualTo("die Leute");
        assertThat(PracticeService.formatGermanDisplay(articleLessNoun)).isEqualTo("Deutschland");

        when(userWordProgressRepository.findLearnedAll(USER_ID)).thenReturn(List.of(
                learnedProgress(dualNoun, TODAY),
                learnedProgress(pluralNoun, TODAY)
        ));
        when(vocabWordRepository.findDistractorSample(any(Pageable.class)))
                .thenReturn(List.of(derNoun, dualNoun, pluralNoun, articleLessNoun));

        QuizResponse deToEn = practiceService.generateQuiz("ALL", null, "DE_TO_EN", 10);
        assertThat(deToEn.questions())
                .extracting(QuizQuestionResponse::prompt)
                .containsExactlyInAnyOrder("der/das Joghurt", "die Leute");

        QuizResponse enToDe = practiceService.generateQuiz("ALL", null, "EN_TO_DE", 10);
        for (QuizQuestionResponse q : enToDe.questions()) {
            assertThat(q.options()).containsExactlyInAnyOrder(
                    "der Tisch", "der/das Joghurt", "die Leute", "Deutschland"
            );
        }
        verify(vocabWordRepository, never()).findAllWithChapter();
    }

    @Test
    void buildOptionsDeduplicatesCaseInsensitivelyAndHandlesTinyDatabase() {
        VocabWord target = noun(1L, "Tisch", "der", "¨-e", "Table");
        VocabWord duplicateMeaning = noun(2L, "Tafel", "die", "-n", "table");
        VocabWord distinct = noun(3L, "Stuhl", "der", "¨-e", "chair");
        when(userWordProgressRepository.findLearnedAll(USER_ID))
                .thenReturn(List.of(learnedProgress(target, TODAY)));
        when(vocabWordRepository.findDistractorSample(any(Pageable.class)))
                .thenReturn(List.of(target, duplicateMeaning, distinct));

        QuizResponse response = practiceService.generateQuiz("ALL", null, "DE_TO_EN", 10);

        List<String> options = response.questions().get(0).options();
        assertThat(options).hasSize(2);
        Set<String> lower = options.stream().map(s -> s.toLowerCase(Locale.ROOT)).collect(Collectors.toSet());
        assertThat(lower).containsExactlyInAnyOrder("table", "chair");
    }

    @Test
    void buildOptionsPrefersSamePartOfSpeechDistractors() {
        VocabWord target = noun(1L, "Tisch", "der", "¨-e", "table");
        VocabWord noun2 = noun(2L, "Stuhl", "der", "¨-e", "chair");
        VocabWord noun3 = noun(3L, "Lampe", "die", "-n", "lamp");
        VocabWord noun4 = noun(4L, "Buch", "das", "¨-er", "book");
        VocabWord verb1 = word(5L, "gehen", null, null, PartOfSpeech.VERB, "to go");
        VocabWord verb2 = word(6L, "lesen", null, null, PartOfSpeech.VERB, "to read");

        when(userWordProgressRepository.findLearnedAll(USER_ID))
                .thenReturn(List.of(learnedProgress(target, TODAY)));
        when(vocabWordRepository.findDistractorSample(any(Pageable.class)))
                .thenReturn(List.of(target, noun2, noun3, noun4, verb1, verb2));

        QuizResponse response = practiceService.generateQuiz("ALL", null, "DE_TO_EN", 10);

        assertThat(response.questions().get(0).options())
                .hasSize(4)
                .containsExactlyInAnyOrder("table", "chair", "lamp", "book")
                .doesNotContain("to go", "to read");
    }

    @Test
    void generateQuizDistractorSamplingIncludesTailPageAndBackfillsFromPreviousPage() {
        VocabWord target = noun(1L, "Tisch", "der", "¨-e", "table");
        VocabWord tailWord = noun(1956L, "Zukunft", "die", null, "future");
        VocabWord prevPageWord1 = noun(1801L, "Fenster", "das", "-", "window");
        VocabWord prevPageWord2 = noun(1802L, "Garten", "der", "¨-", "garden");

        Random tailSelectingRandom = new Random(0L) {
            @Override
            public int nextInt(int bound) {
                if (bound == 14) {
                    return 13; // tail page for 1956 words / 150 per page
                }
                return super.nextInt(bound);
            }
        };
        PracticeService tailService = new PracticeService(
                vocabWordRepository,
                userWordProgressRepository,
                practiceAttemptRepository,
                currentUserService,
                FIXED_CLOCK,
                tailSelectingRandom
        );

        when(userWordProgressRepository.findLearnedAll(USER_ID))
                .thenReturn(List.of(learnedProgress(target, TODAY)));
        when(vocabWordRepository.count()).thenReturn(1956L);
        when(vocabWordRepository.findDistractorSample(PageRequest.of(13, 150)))
                .thenReturn(List.of(tailWord));
        when(vocabWordRepository.findDistractorSample(PageRequest.of(12, 150)))
                .thenReturn(List.of(prevPageWord1, prevPageWord2));

        QuizResponse response = tailService.generateQuiz("ALL", null, "DE_TO_EN", 1);

        assertThat(response.questions()).hasSize(1);
        assertThat(response.questions().get(0).options())
                .containsExactlyInAnyOrder("table", "future", "window", "garden");
        verify(vocabWordRepository).findDistractorSample(PageRequest.of(13, 150));
        verify(vocabWordRepository).findDistractorSample(PageRequest.of(12, 150));
    }

    @Test
    void generateQuizRejectsInvalidLimitScopeAndType() {
        assertThatThrownBy(() -> practiceService.generateQuiz("ALL", null, "MIXED", 0))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> practiceService.generateQuiz("ALL", null, "MIXED", 101))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> practiceService.generateQuiz("WEEKLY", null, "MIXED", 10))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> practiceService.generateQuiz("ALL", null, "SPELLING", 10))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void submitAnswerRejectsMissingWordUnlearnedWordAndIneligibleArticle() {
        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 999L))
                .thenReturn(Optional.empty());
        when(vocabWordRepository.existsById(999L)).thenReturn(false);
        assertThatThrownBy(() -> practiceService.submitAnswer(new PracticeSubmitRequest(999L, QuestionType.DE_TO_EN, "table")))
                .isInstanceOf(ResourceNotFoundException.class);

        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 1L))
                .thenReturn(Optional.empty());
        when(vocabWordRepository.existsById(1L)).thenReturn(true);
        assertThatThrownBy(() -> practiceService.submitAnswer(new PracticeSubmitRequest(1L, QuestionType.DE_TO_EN, "table")))
                .isInstanceOf(BadRequestException.class);

        VocabWord unlearned = noun(10L, "Tisch", "der", "¨-e", "table");
        UserWordProgress unlearnedProgress = new UserWordProgress(user, unlearned);
        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 10L))
                .thenReturn(Optional.of(unlearnedProgress));
        assertThatThrownBy(() -> practiceService.submitAnswer(new PracticeSubmitRequest(10L, QuestionType.DE_TO_EN, "table")))
                .isInstanceOf(BadRequestException.class);
        verify(practiceAttemptRepository, never()).save(any());

        VocabWord dual = noun(2L, "Joghurt", "der/das", "-s", "yogurt");
        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 2L))
                .thenReturn(Optional.of(learnedProgress(dual, TODAY)));
        assertThatThrownBy(() -> practiceService.submitAnswer(new PracticeSubmitRequest(2L, QuestionType.ARTICLE, "der")))
                .isInstanceOf(BadRequestException.class);

        VocabWord pluralOnly = noun(3L, "Leute", "die", "(Pl.)", "people");
        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 3L))
                .thenReturn(Optional.of(learnedProgress(pluralOnly, TODAY)));
        assertThatThrownBy(() -> practiceService.submitAnswer(new PracticeSubmitRequest(3L, QuestionType.ARTICLE, "die")))
                .isInstanceOf(BadRequestException.class);
        verify(practiceAttemptRepository, never()).save(any());
    }

    @Test
    void submitAnswerGradesCaseInsensitivelyAndAppliesSm2OnCorrectAnswer() {
        VocabWord learnedWord = noun(1L, "Tisch", "der", "¨-e", "table");
        UserWordProgress progress = learnedProgress(learnedWord, YESTERDAY);
        progress.setCorrectCount(2);
        progress.setIncorrectCount(1);
        progress.setRepetitions(1);
        progress.setIntervalDays(1);
        progress.setEaseFactor(2.5);

        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 1L))
                .thenReturn(Optional.of(progress));
        when(userWordProgressRepository.save(any(UserWordProgress.class))).thenAnswer(inv -> inv.getArgument(0));
        when(practiceAttemptRepository.save(any(PracticeAttempt.class))).thenAnswer(inv -> inv.getArgument(0));

        PracticeSubmitResponse response = practiceService.submitAnswer(
                new PracticeSubmitRequest(1L, QuestionType.EN_TO_DE, "  DER tisch  ")
        );

        assertThat(response.correct()).isTrue();
        assertThat(response.correctAnswer()).isEqualTo("der Tisch");
        assertThat(response.word().correctCount()).isEqualTo(3);
        assertThat(response.word().incorrectCount()).isEqualTo(1);
        assertThat(response.word().lastPracticedAt()).isEqualTo(NOW);
        assertThat(response.word().repetitions()).isEqualTo(2);
        assertThat(response.word().intervalDays()).isEqualTo(6);
        assertThat(response.word().easeFactor()).isEqualTo(2.5);
        assertThat(response.word().nextReviewDate()).isEqualTo(TODAY.plusDays(6));

        ArgumentCaptor<PracticeAttempt> captor = ArgumentCaptor.forClass(PracticeAttempt.class);
        verify(practiceAttemptRepository).save(captor.capture());
        PracticeAttempt attempt = captor.getValue();
        assertThat(attempt.getUser()).isSameAs(user);
        assertThat(attempt.getWord()).isSameAs(learnedWord);
        assertThat(attempt.getQuestionType()).isEqualTo(QuestionType.EN_TO_DE);
        assertThat(attempt.isCorrect()).isTrue();
        assertThat(attempt.getAttemptedAt()).isEqualTo(NOW);
        verify(userWordProgressRepository).save(progress);
    }

    @Test
    void submitAnswerResetsSm2AndIncrementsIncorrectCountOnWrongAnswer() {
        VocabWord learnedWord = noun(1L, "Buch", "das", "¨-er", "book");
        UserWordProgress progress = learnedProgress(learnedWord, YESTERDAY);
        progress.setRepetitions(3);
        progress.setIntervalDays(15);
        progress.setEaseFactor(2.5);

        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 1L))
                .thenReturn(Optional.of(progress));
        when(userWordProgressRepository.save(any(UserWordProgress.class))).thenAnswer(inv -> inv.getArgument(0));
        when(practiceAttemptRepository.save(any(PracticeAttempt.class))).thenAnswer(inv -> inv.getArgument(0));

        PracticeSubmitResponse response = practiceService.submitAnswer(
                new PracticeSubmitRequest(1L, QuestionType.ARTICLE, "der")
        );

        assertThat(response.correct()).isFalse();
        assertThat(response.correctAnswer()).isEqualTo("das");
        assertThat(response.word().correctCount()).isZero();
        assertThat(response.word().incorrectCount()).isEqualTo(1);
        assertThat(response.word().lastPracticedAt()).isEqualTo(NOW);
        assertThat(response.word().repetitions()).isZero();
        assertThat(response.word().intervalDays()).isEqualTo(1);
        assertThat(response.word().easeFactor()).isCloseTo(1.96, within(0.0001));
        assertThat(response.word().nextReviewDate()).isEqualTo(TODAY.plusDays(1));

        ArgumentCaptor<PracticeAttempt> captor = ArgumentCaptor.forClass(PracticeAttempt.class);
        verify(practiceAttemptRepository).save(captor.capture());
        assertThat(captor.getValue().getUser()).isSameAs(user);
        assertThat(captor.getValue().isCorrect()).isFalse();
        assertThat(captor.getValue().getAttemptedAt()).isEqualTo(NOW);
        verify(userWordProgressRepository).save(progress);
    }

    private UserWordProgress learnedProgress(VocabWord word, LocalDate learnedDate) {
        UserWordProgress progress = new UserWordProgress(user, word);
        progress.setLearned(true);
        progress.setLearnedDate(learnedDate);
        progress.setNextReviewDate(learnedDate.plusDays(1));
        return progress;
    }

    private VocabWord noun(Long id, String germanWord, String article, String pluralForm, String englishMeaning) {
        return word(id, germanWord, article, pluralForm, PartOfSpeech.NOUN, englishMeaning);
    }

    private VocabWord word(
            Long id,
            String germanWord,
            String article,
            String pluralForm,
            PartOfSpeech pos,
            String englishMeaning
    ) {
        VocabWord vocabWord = new VocabWord();
        vocabWord.setId(id);
        vocabWord.setChapter(chapter1);
        vocabWord.setGermanWord(germanWord);
        vocabWord.setArticle(article);
        vocabWord.setPluralForm(pluralForm);
        vocabWord.setPartOfSpeech(pos);
        vocabWord.setEnglishMeaning(englishMeaning);
        return vocabWord;
    }
}
