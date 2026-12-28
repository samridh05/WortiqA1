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
import com.netzwerk.vocab.repository.PracticeAttemptRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TypedRecallTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-28T10:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.now(FIXED_CLOCK);
    private static final LocalDate YESTERDAY = TODAY.minusDays(1);
    private static final LocalDateTime NOW = LocalDateTime.now(FIXED_CLOCK);
    private static final Long USER_ID = 10L;

    @Mock
    private VocabWordRepository vocabWordRepository;

    @Mock
    private UserWordProgressRepository userWordProgressRepository;

    @Mock
    private PracticeAttemptRepository practiceAttemptRepository;

    private PracticeService practiceService;
    private Chapter chapter1;
    private AppUser user;

    @BeforeEach
    void setUp() {
        chapter1 = new Chapter(1, "A1.1", "Guten Tag", "Greetings");
        chapter1.setId(1L);
        user = new AppUser("learner@example.com", "Learner", "hash", NOW);
        user.setId(USER_ID);
        CurrentUserService currentUserService = new CurrentUserService(null) {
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
    void matchesExactCaseWhitespaceAndUmlautFallback() {
        VocabWord tisch = noun(1L, "Tisch", "der", "table");
        VocabWord kuehlschrank = noun(2L, "Kühlschrank", "der", "refrigerator");
        VocabWord strasse = noun(3L, "Straße", "die", "street");
        VocabWord loeffel = noun(4L, "Löffel", "der", "spoon");

        assertThat(PracticeService.matchesTypedAnswer(tisch, "der Tisch")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(tisch, "  DER   tisch  ")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(kuehlschrank, "der kuehlschrank")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(kuehlschrank, "der Kühlschrank")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(strasse, "die strasse")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(strasse, "die Straße")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(loeffel, "der loeffel")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(tisch, "   ")).isFalse();
        assertThat(PracticeService.matchesTypedAnswer(tisch, null)).isFalse();
    }

    @Test
    void singleArticleNounRequiresArticle() {
        VocabWord tisch = noun(1L, "Tisch", "der", "table");
        assertThat(PracticeService.matchesTypedAnswer(tisch, "Tisch")).isFalse();
        assertThat(PracticeService.matchesTypedAnswer(tisch, "tisch")).isFalse();
        assertThat(PracticeService.matchesTypedAnswer(tisch, "die Tisch")).isFalse();
        assertThat(PracticeService.matchesTypedAnswer(tisch, "das Tisch")).isFalse();
    }

    @Test
    void dualArticleNounAcceptsEitherSingleOrFullDualArticle() {
        VocabWord joghurt = noun(5L, "Joghurt", "der/das", "yogurt");
        assertThat(PracticeService.matchesTypedAnswer(joghurt, "der joghurt")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(joghurt, "das joghurt")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(joghurt, "der/das joghurt")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(joghurt, "DER / DAS Joghurt")).isFalse();
        assertThat(PracticeService.matchesTypedAnswer(joghurt, "die joghurt")).isFalse();
        assertThat(PracticeService.matchesTypedAnswer(joghurt, "Joghurt")).isFalse();
    }

    @Test
    void nonNounDoesNotRequireArticle() {
        VocabWord gehen = word(6L, "gehen", null, PartOfSpeech.VERB, "to go");
        assertThat(PracticeService.matchesTypedAnswer(gehen, "gehen")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(gehen, "  GEHEN ")).isTrue();
        assertThat(PracticeService.matchesTypedAnswer(gehen, "kommen")).isFalse();
    }

    @Test
    void enToDeTypedReturnsEmptyOptionsAndSkipsDistractorSample() {
        VocabWord tisch = noun(1L, "Tisch", "der", "table");
        when(userWordProgressRepository.findLearnedAll(USER_ID))
                .thenReturn(List.of(learnedProgress(tisch)));

        QuizResponse response = practiceService.generateQuiz("ALL", null, "EN_TO_DE_TYPED", 10);

        assertThat(response.emptyReason()).isNull();
        assertThat(response.questions()).hasSize(1);
        QuizQuestionResponse q = response.questions().get(0);
        assertThat(q.questionType()).isEqualTo(QuestionType.EN_TO_DE_TYPED);
        assertThat(q.prompt()).isEqualTo("table");
        assertThat(q.options()).isEmpty();
        verify(vocabWordRepository, never()).findDistractorSample(any(Pageable.class));
        verify(vocabWordRepository, never()).count();
    }

    @Test
    void mixedModeNeverEmitsEnToDeTyped() {
        VocabWord tisch = noun(1L, "Tisch", "der", "table");
        VocabWord buch = noun(2L, "Buch", "das", "book");
        VocabWord lampe = noun(3L, "Lampe", "die", "lamp");
        VocabWord gehen = word(4L, "gehen", null, PartOfSpeech.VERB, "to go");
        List<UserWordProgress> learned = List.of(
                learnedProgress(tisch),
                learnedProgress(buch),
                learnedProgress(lampe),
                learnedProgress(gehen)
        );
        when(userWordProgressRepository.findLearnedAll(USER_ID)).thenReturn(learned);
        when(vocabWordRepository.count()).thenReturn(4L);
        when(vocabWordRepository.findDistractorSample(any(Pageable.class)))
                .thenReturn(List.of(tisch, buch, lampe, gehen));

        for (long seed = 0; seed < 25; seed++) {
            PracticeService seeded = new PracticeService(
                    vocabWordRepository,
                    userWordProgressRepository,
                    practiceAttemptRepository,
                    new CurrentUserService(null) {
                        @Override
                        public Long getCurrentUserId() {
                            return USER_ID;
                        }

                        @Override
                        public AppUser getCurrentUser() {
                            return user;
                        }
                    },
                    FIXED_CLOCK,
                    new Random(seed)
            );
            QuizResponse response = seeded.generateQuiz("ALL", null, "MIXED", 10);
            assertThat(response.questions())
                    .extracting(QuizQuestionResponse::questionType)
                    .doesNotContain(QuestionType.EN_TO_DE_TYPED);
        }
    }

    @Test
    void submitTypedAnswerUsesMatchesTypedAnswerAndUpdatesSm2() {
        VocabWord kuehlschrank = noun(2L, "Kühlschrank", "der", "refrigerator");
        UserWordProgress progress = learnedProgress(kuehlschrank);
        when(userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(USER_ID, 2L))
                .thenReturn(Optional.of(progress));
        when(userWordProgressRepository.save(any(UserWordProgress.class))).thenAnswer(inv -> inv.getArgument(0));
        when(practiceAttemptRepository.save(any(PracticeAttempt.class))).thenAnswer(inv -> inv.getArgument(0));

        PracticeSubmitResponse response = practiceService.submitAnswer(
                new PracticeSubmitRequest(2L, QuestionType.EN_TO_DE_TYPED, "  DER   kuehlschrank ")
        );

        assertThat(response.correct()).isTrue();
        assertThat(response.correctAnswer()).isEqualTo("der Kühlschrank");
        assertThat(response.word().correctCount()).isEqualTo(1);
        assertThat(response.word().repetitions()).isEqualTo(1);
        assertThat(response.word().intervalDays()).isEqualTo(1);
    }

    private UserWordProgress learnedProgress(VocabWord word) {
        UserWordProgress progress = new UserWordProgress(user, word);
        progress.setLearned(true);
        progress.setLearnedDate(YESTERDAY);
        progress.setNextReviewDate(TODAY);
        return progress;
    }

    private VocabWord noun(Long id, String germanWord, String article, String englishMeaning) {
        return word(id, germanWord, article, PartOfSpeech.NOUN, englishMeaning);
    }

    private VocabWord word(Long id, String germanWord, String article, PartOfSpeech pos, String englishMeaning) {
        VocabWord w = new VocabWord();
        w.setId(id);
        w.setChapter(chapter1);
        w.setGermanWord(germanWord);
        w.setArticle(article);
        w.setPartOfSpeech(pos);
        w.setEnglishMeaning(englishMeaning);
        return w;
    }
}
