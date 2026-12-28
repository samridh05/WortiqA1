package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.DailyWordResponse;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.entity.DailyWord;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.repository.DailyWordRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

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
class LearnServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-27T08:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.now(FIXED_CLOCK);
    private static final String ALL_LEARNED_MESSAGE = "All words in the selected chapters are already learned.";
    private static final Long USER_ID = 55L;

    @Mock
    private DailyWordRepository dailyWordRepository;

    @Mock
    private VocabWordRepository vocabWordRepository;

    @Mock
    private UserWordProgressRepository userWordProgressRepository;

    private CurrentUserService currentUserService;

    private LearnService learnService;
    private Chapter chapter1;
    private Chapter chapter2;
    private AppUser user;

    @BeforeEach
    void setUp() {
        chapter1 = new Chapter(1, "A1.1", "Guten Tag", "Greetings");
        chapter1.setId(1L);
        chapter2 = new Chapter(2, "A1.1", "Freunde", "Friends");
        chapter2.setId(2L);
        user = new AppUser("user@example.com", "Learner", "hash", LocalDateTime.now(FIXED_CLOCK));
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
        learnService = new LearnService(
                dailyWordRepository,
                vocabWordRepository,
                userWordProgressRepository,
                currentUserService,
                FIXED_CLOCK,
                new Random(0L)
        );
    }

    @Test
    void getDailyWordCreatesAndPersistsDailyWordForCurrentUserWhenNoneExistsForToday() {
        VocabWord candidate = vocabWord(10L, chapter1, "Tisch", "table");
        when(dailyWordRepository.findByUser_IdAndAssignedDateWithWord(USER_ID, TODAY)).thenReturn(Optional.empty());
        when(vocabWordRepository.findUnlearnedForUser(USER_ID)).thenReturn(List.of(candidate));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 10L)).thenReturn(Optional.empty());

        DailyWordResponse response = learnService.getDailyWord(null);

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.message()).isNull();
        assertThat(response.word().id()).isEqualTo(10L);
        assertThat(response.word().isLearned()).isFalse();

        ArgumentCaptor<DailyWord> captor = ArgumentCaptor.forClass(DailyWord.class);
        verify(dailyWordRepository).save(captor.capture());
        assertThat(captor.getValue().getUser()).isSameAs(user);
        assertThat(captor.getValue().getAssignedDate()).isEqualTo(TODAY);
        assertThat(captor.getValue().getWord()).isSameAs(candidate);
    }

    @Test
    void getDailyWordKeepsExistingWhenNoFilter() {
        VocabWord existingWord = vocabWord(1L, chapter1, "Haus", "house");
        DailyWord existing = new DailyWord(user, TODAY, existingWord);
        when(dailyWordRepository.findByUser_IdAndAssignedDateWithWord(USER_ID, TODAY))
                .thenReturn(Optional.of(existing));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 1L)).thenReturn(Optional.empty());

        DailyWordResponse response = learnService.getDailyWord(null);

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.word().id()).isEqualTo(1L);
        verify(dailyWordRepository, never()).save(any());
        verify(vocabWordRepository, never()).findUnlearnedForUser(any());
    }

    @Test
    void getDailyWordKeepsExistingWhenMatchingChapterFilter() {
        VocabWord existingWord = vocabWord(2L, chapter2, "Stuhl", "chair");
        DailyWord existing = new DailyWord(user, TODAY, existingWord);
        when(dailyWordRepository.findByUser_IdAndAssignedDateWithWord(USER_ID, TODAY))
                .thenReturn(Optional.of(existing));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 2L)).thenReturn(Optional.empty());

        DailyWordResponse response = learnService.getDailyWord(List.of(2, 3));

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.word().id()).isEqualTo(2L);
        verify(dailyWordRepository, never()).save(any());
    }

    @Test
    void getDailyWordReturnsInScopeWordWithoutOverwritingAlreadyLearnedOutOfScopeDailyWord() {
        VocabWord existingWord = vocabWord(3L, chapter1, "Buch", "book");
        VocabWord inScopeWord = vocabWord(4L, chapter2, "Auto", "car");
        UserWordProgress learnedProgress = new UserWordProgress(user, existingWord);
        learnedProgress.setLearned(true);
        learnedProgress.setLearnedDate(TODAY);
        DailyWord existing = new DailyWord(user, TODAY, existingWord);

        when(dailyWordRepository.findByUser_IdAndAssignedDateWithWord(USER_ID, TODAY))
                .thenReturn(Optional.of(existing));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 3L))
                .thenReturn(Optional.of(learnedProgress));
        when(vocabWordRepository.findUnlearnedForUserByChapters(USER_ID, List.of(2)))
                .thenReturn(List.of(inScopeWord));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 4L))
                .thenReturn(Optional.empty());

        DailyWordResponse response = learnService.getDailyWord(List.of(2));

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.word().id()).isEqualTo(4L);
        assertThat(response.word().chapterNumber()).isEqualTo(2);
        assertThat(existing.getWord()).isSameAs(existingWord);
        verify(dailyWordRepository, never()).save(any());
        verify(vocabWordRepository).findUnlearnedForUserByChapters(USER_ID, List.of(2));
    }

    @Test
    void getDailyWordReassignsWhenExistingUnlearnedWordIsOutsideRequestedChapters() {
        VocabWord oldWord = vocabWord(1L, chapter1, "Tisch", "table");
        VocabWord newWord = vocabWord(2L, chapter2, "Auto", "car");
        DailyWord existing = new DailyWord(user, TODAY, oldWord);

        when(dailyWordRepository.findByUser_IdAndAssignedDateWithWord(USER_ID, TODAY))
                .thenReturn(Optional.of(existing));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 1L)).thenReturn(Optional.empty());
        when(vocabWordRepository.findUnlearnedForUserByChapters(USER_ID, List.of(2))).thenReturn(List.of(newWord));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 2L)).thenReturn(Optional.empty());

        DailyWordResponse response = learnService.getDailyWord(List.of(2));

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.word().id()).isEqualTo(2L);
        assertThat(existing.getWord()).isSameAs(newWord);
        verify(dailyWordRepository).save(existing);
    }

    @Test
    void getDailyWordReturnsAllLearnedWhenNoUnlearnedWordsRemain() {
        when(dailyWordRepository.findByUser_IdAndAssignedDateWithWord(USER_ID, TODAY)).thenReturn(Optional.empty());
        when(vocabWordRepository.findUnlearnedForUserByChapters(USER_ID, List.of(1))).thenReturn(List.of());

        DailyWordResponse response = learnService.getDailyWord(List.of(1));

        assertThat(response.status()).isEqualTo("ALL_LEARNED");
        assertThat(response.message()).isEqualTo(ALL_LEARNED_MESSAGE);
        assertThat(response.word()).isNull();
        verify(dailyWordRepository, never()).save(any());
    }

    @Test
    void getRandomWordAvoidsExcludeWordIdWhenAlternativesExist() {
        VocabWord excluded = vocabWord(1L, chapter1, "Tisch", "table");
        VocabWord other = vocabWord(2L, chapter1, "Stuhl", "chair");
        when(vocabWordRepository.findUnlearnedForUserByChapters(USER_ID, List.of(1)))
                .thenReturn(List.of(excluded, other));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 2L))
                .thenReturn(Optional.empty());

        for (int i = 0; i < 10; i++) {
            DailyWordResponse response = learnService.getRandomWord(List.of(1), 1L);
            assertThat(response.status()).isEqualTo("ASSIGNED");
            assertThat(response.word().id()).isEqualTo(2L);
        }
    }

    @Test
    void getRandomWordReturnsExcludeWordIdWhenItIsSoleUnlearnedWordAndHydratesProgress() {
        VocabWord sole = vocabWord(1L, chapter1, "Tisch", "table");
        UserWordProgress progress = new UserWordProgress(user, sole);
        progress.setLearned(false);
        progress.setCorrectCount(3);
        progress.setIncorrectCount(1);
        when(vocabWordRepository.findUnlearnedForUser(USER_ID)).thenReturn(List.of(sole));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 1L))
                .thenReturn(Optional.of(progress));

        DailyWordResponse response = learnService.getRandomWord(null, 1L);

        assertThat(response.status()).isEqualTo("ASSIGNED");
        assertThat(response.word().id()).isEqualTo(1L);
        assertThat(response.word().correctCount()).isEqualTo(3);
        assertThat(response.word().incorrectCount()).isEqualTo(1);
    }

    @Test
    void getRandomWordReturnsAllLearnedWhenEmpty() {
        when(vocabWordRepository.findUnlearnedForUser(USER_ID)).thenReturn(List.of());

        DailyWordResponse response = learnService.getRandomWord(null, null);

        assertThat(response.status()).isEqualTo("ALL_LEARNED");
        assertThat(response.message()).isEqualTo(ALL_LEARNED_MESSAGE);
        assertThat(response.word()).isNull();
    }

    private VocabWord vocabWord(Long id, Chapter chapter, String german, String english) {
        VocabWord word = new VocabWord();
        word.setId(id);
        word.setChapter(chapter);
        word.setGermanWord(german);
        word.setArticle("der");
        word.setPartOfSpeech(PartOfSpeech.NOUN);
        word.setEnglishMeaning(english);
        return word;
    }
}
