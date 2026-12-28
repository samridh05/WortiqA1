package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.CreateWordRequest;
import com.netzwerk.vocab.dto.ImportChapterSeed;
import com.netzwerk.vocab.dto.ImportResponse;
import com.netzwerk.vocab.dto.ImportWordItem;
import com.netzwerk.vocab.dto.VocabWordResponse;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.exception.BadRequestException;
import com.netzwerk.vocab.exception.DuplicateWordException;
import com.netzwerk.vocab.exception.ResourceNotFoundException;
import com.netzwerk.vocab.repository.ChapterRepository;
import com.netzwerk.vocab.repository.DailyWordRepository;
import com.netzwerk.vocab.repository.PracticeAttemptRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VocabWordServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-27T12:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.now(FIXED_CLOCK);
    private static final Long USER_ID = 77L;

    @Mock
    private VocabWordRepository vocabWordRepository;

    @Mock
    private ChapterRepository chapterRepository;

    @Mock
    private UserWordProgressRepository userWordProgressRepository;

    @Mock
    private DailyWordRepository dailyWordRepository;

    @Mock
    private PracticeAttemptRepository practiceAttemptRepository;

    private CurrentUserService currentUserService;

    private VocabWordService vocabWordService;
    private Chapter chapter1;
    private AppUser user;

    @BeforeEach
    void setUp() {
        chapter1 = new Chapter(1, "A1.1", "Guten Tag", "Greetings");
        chapter1.setId(1L);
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
        vocabWordService = new VocabWordService(
                vocabWordRepository,
                chapterRepository,
                userWordProgressRepository,
                dailyWordRepository,
                practiceAttemptRepository,
                currentUserService,
                FIXED_CLOCK
        );
    }

    @Test
    void getWordsHydratesProgressInSingleBatchAndFiltersByLearned() {
        VocabWord w1 = vocabWord(1L, chapter1, "Tisch", "der", "table", false);
        VocabWord w2 = vocabWord(2L, chapter1, "Stuhl", "der", "chair", true);
        UserWordProgress p2 = new UserWordProgress(user, w2);
        p2.setLearned(true);
        p2.setLearnedDate(TODAY);

        when(vocabWordRepository.findByChapterFilter(1)).thenReturn(List.of(w1, w2));
        when(userWordProgressRepository.findByUser_IdAndWord_IdIn(USER_ID, List.of(1L, 2L)))
                .thenReturn(List.of(p2));

        List<VocabWordResponse> all = vocabWordService.getWords(1, null);
        assertThat(all).hasSize(2);
        assertThat(all.get(0).isLearned()).isFalse();
        assertThat(all.get(0).isCustom()).isFalse();
        assertThat(all.get(1).isLearned()).isTrue();
        assertThat(all.get(1).isCustom()).isTrue();

        List<VocabWordResponse> onlyLearned = vocabWordService.getWords(1, true);
        assertThat(onlyLearned).extracting(VocabWordResponse::id).containsExactly(2L);

        List<VocabWordResponse> onlyUnlearned = vocabWordService.getWords(1, false);
        assertThat(onlyUnlearned).extracting(VocabWordResponse::id).containsExactly(1L);
    }

    @Test
    void getWordsSkipsProgressQueryWhenNoWordsMatch() {
        when(vocabWordRepository.findByChapterFilter(9)).thenReturn(List.of());

        assertThat(vocabWordService.getWords(9, null)).isEmpty();
        verify(userWordProgressRepository, never()).findByUser_IdAndWord_IdIn(any(), any());
    }

    @Test
    void getWordsSupportsMultiChapterFilterAndIntersectsWithSingleChapter() {
        Chapter chapter2 = new Chapter(2, "A1.1", "Freunde", "Friends");
        chapter2.setId(2L);
        VocabWord w1 = vocabWord(1L, chapter1, "Tisch", "der", "table", false);
        VocabWord w2 = vocabWord(2L, chapter2, "Auto", "das", "car", false);

        when(vocabWordRepository.findByChapters(List.of(1, 2))).thenReturn(List.of(w1, w2));
        when(userWordProgressRepository.findByUser_IdAndWord_IdIn(USER_ID, List.of(1L, 2L)))
                .thenReturn(List.of());

        List<VocabWordResponse> multi = vocabWordService.getWords(null, java.util.Arrays.asList(1, 2, 1, null), null);
        assertThat(multi).extracting(VocabWordResponse::id).containsExactly(1L, 2L);
        verify(vocabWordRepository).findByChapters(List.of(1, 2));

        // Disjoint chapterNumber & chapters returns empty without querying repository
        assertThat(vocabWordService.getWords(7, List.of(1, 2), null)).isEmpty();

        // Overlapping chapterNumber & chapters narrows to that single chapter
        when(vocabWordRepository.findByChapterFilter(1)).thenReturn(List.of(w1));
        when(userWordProgressRepository.findByUser_IdAndWord_IdIn(USER_ID, List.of(1L)))
                .thenReturn(List.of());
        List<VocabWordResponse> narrowed = vocabWordService.getWords(1, List.of(1, 2), null);
        assertThat(narrowed).extracting(VocabWordResponse::id).containsExactly(1L);
    }

    @Test
    void importChaptersSkipsDbAndIntraPayloadDuplicatesCaseInsensitivelyAndMarksCustom() {
        when(chapterRepository.findByChapterNumber(1)).thenReturn(Optional.of(chapter1));
        when(vocabWordRepository.existsByChapter_ChapterNumberAndGermanWordIgnoreCase(1, "Hallo"))
                .thenReturn(true);
        when(vocabWordRepository.existsByChapter_ChapterNumberAndGermanWordIgnoreCase(1, "Tisch"))
                .thenReturn(false);
        when(vocabWordRepository.save(any(VocabWord.class))).thenAnswer(inv -> inv.getArgument(0));

        ImportChapterSeed seed = new ImportChapterSeed(
                1,
                "A1.1",
                "Guten Tag",
                "Greetings",
                List.of(
                        wordItem("Hallo", null, PartOfSpeech.EXPRESSION, "hello"),
                        wordItem("Tisch", "der", PartOfSpeech.NOUN, "table"),
                        wordItem("  tisch ", "der", PartOfSpeech.NOUN, "table duplicate")
                )
        );

        ImportResponse response = vocabWordService.importChapters(List.of(seed));

        assertThat(response.insertedCount()).isEqualTo(1);
        assertThat(response.skippedCount()).isEqualTo(2);
        ArgumentCaptor<VocabWord> captor = ArgumentCaptor.forClass(VocabWord.class);
        verify(vocabWordRepository, times(1)).save(captor.capture());
        assertThat(captor.getValue().isCustom()).isTrue();
    }

    @Test
    void importChaptersAutoCreatesMissingChapterWhenSublevelAndTitleProvided() {
        when(chapterRepository.findByChapterNumber(13)).thenReturn(Optional.empty());
        when(chapterRepository.save(any(Chapter.class))).thenAnswer(inv -> {
            Chapter saved = inv.getArgument(0);
            saved.setId(13L);
            return saved;
        });
        when(vocabWordRepository.save(any(VocabWord.class))).thenAnswer(inv -> inv.getArgument(0));

        ImportChapterSeed seed = new ImportChapterSeed(
                13,
                "A2.1",
                "Extra",
                "Bonus chapter",
                List.of(wordItem("Stern", "der", PartOfSpeech.NOUN, "star"))
        );

        ImportResponse response = vocabWordService.importChapters(List.of(seed));

        assertThat(response.insertedCount()).isEqualTo(1);
        assertThat(response.skippedCount()).isZero();
        ArgumentCaptor<Chapter> captor = ArgumentCaptor.forClass(Chapter.class);
        verify(chapterRepository).save(captor.capture());
        assertThat(captor.getValue().getChapterNumber()).isEqualTo(13);
        assertThat(captor.getValue().getSublevel()).isEqualTo("A2.1");
        assertThat(captor.getValue().getTitle()).isEqualTo("Extra");
    }

    @Test
    void importChaptersThrowsBadRequestWhenMissingChapterLacksSublevelOrTitle() {
        when(chapterRepository.findByChapterNumber(99)).thenReturn(Optional.empty());

        ImportChapterSeed missingTitle = new ImportChapterSeed(
                99,
                "A1.1",
                "   ",
                null,
                List.of(wordItem("Test", "der", PartOfSpeech.NOUN, "test"))
        );

        assertThatThrownBy(() -> vocabWordService.importChapters(List.of(missingTitle)))
                .isInstanceOf(BadRequestException.class);
        verify(chapterRepository, never()).save(any());
        verify(vocabWordRepository, never()).save(any());
    }

    @Test
    void createWordMarksCustomTrueAndReturnsDefaultProgress() {
        when(chapterRepository.findByChapterNumber(1)).thenReturn(Optional.of(chapter1));
        when(vocabWordRepository.existsByChapter_ChapterNumberAndGermanWordIgnoreCase(1, "Kaffee"))
                .thenReturn(false);
        when(vocabWordRepository.save(any(VocabWord.class))).thenAnswer(inv -> {
            VocabWord w = inv.getArgument(0);
            w.setId(50L);
            return w;
        });

        CreateWordRequest request = new CreateWordRequest(
                1, "  Kaffee ", "der", null, PartOfSpeech.NOUN, null, " coffee ", null, null
        );
        VocabWordResponse created = vocabWordService.createWord(request);

        assertThat(created.id()).isEqualTo(50L);
        assertThat(created.germanWord()).isEqualTo("Kaffee");
        assertThat(created.englishMeaning()).isEqualTo("coffee");
        assertThat(created.isCustom()).isTrue();
        assertThat(created.isLearned()).isFalse();
        assertThat(created.easeFactor()).isEqualTo(2.5);
    }

    @Test
    void createWordThrowsResourceNotFoundWhenChapterMissing() {
        when(chapterRepository.findByChapterNumber(99)).thenReturn(Optional.empty());

        CreateWordRequest request = new CreateWordRequest(
                99, "Tisch", "der", "¨-e", PartOfSpeech.NOUN, null, "table", null, null
        );

        assertThatThrownBy(() -> vocabWordService.createWord(request))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(vocabWordRepository, never()).save(any());
    }

    @Test
    void createWordThrowsDuplicateWordExceptionWhenWordAlreadyExists() {
        when(chapterRepository.findByChapterNumber(1)).thenReturn(Optional.of(chapter1));
        when(vocabWordRepository.existsByChapter_ChapterNumberAndGermanWordIgnoreCase(1, "Tisch"))
                .thenReturn(true);

        CreateWordRequest request = new CreateWordRequest(
                1, "  Tisch ", "der", "¨-e", PartOfSpeech.NOUN, null, "table", null, null
        );

        assertThatThrownBy(() -> vocabWordService.createWord(request))
                .isInstanceOf(DuplicateWordException.class);
        verify(vocabWordRepository, never()).save(any());
    }

    @Test
    void deleteWordDeletesReferencingRowsAndCustomWord() {
        VocabWord custom = vocabWord(20L, chapter1, "Wunsch", "der", "wish", true);
        when(vocabWordRepository.findById(20L)).thenReturn(Optional.of(custom));

        vocabWordService.deleteWord(20L);

        InOrder order = inOrder(dailyWordRepository, practiceAttemptRepository, userWordProgressRepository, vocabWordRepository);
        order.verify(dailyWordRepository).deleteByWord_Id(20L);
        order.verify(practiceAttemptRepository).deleteByWord_Id(20L);
        order.verify(userWordProgressRepository).deleteByWord_Id(20L);
        order.verify(vocabWordRepository).delete(custom);
    }

    @Test
    void deleteWordRejectsSeededWordAndMissingWord() {
        VocabWord seeded = vocabWord(1L, chapter1, "Hallo", null, "hello", false);
        when(vocabWordRepository.findById(1L)).thenReturn(Optional.of(seeded));

        assertThatThrownBy(() -> vocabWordService.deleteWord(1L))
                .isInstanceOf(BadRequestException.class);
        verify(dailyWordRepository, never()).deleteByWord_Id(any());
        verify(practiceAttemptRepository, never()).deleteByWord_Id(any());
        verify(userWordProgressRepository, never()).deleteByWord_Id(any());
        verify(vocabWordRepository, never()).delete(any());

        when(vocabWordRepository.findById(404L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> vocabWordService.deleteWord(404L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void markAsLearnedCreatesUserProgressAndIsIdempotentWhenAlreadyLearned() {
        VocabWord word = vocabWord(5L, chapter1, "Tisch", "der", "table", false);
        when(vocabWordRepository.findByIdWithChapter(5L)).thenReturn(Optional.of(word));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 5L)).thenReturn(Optional.empty());
        when(userWordProgressRepository.save(any(UserWordProgress.class))).thenAnswer(inv -> inv.getArgument(0));

        VocabWordResponse first = vocabWordService.markAsLearned(5L);
        assertThat(first.isLearned()).isTrue();
        assertThat(first.learnedDate()).isEqualTo(TODAY);
        assertThat(first.easeFactor()).isEqualTo(2.5);
        assertThat(first.intervalDays()).isZero();
        assertThat(first.repetitions()).isZero();
        assertThat(first.nextReviewDate()).isEqualTo(TODAY.plusDays(1));

        LocalDate earlier = TODAY.minusDays(5);
        UserWordProgress existing = new UserWordProgress(user, word);
        existing.setLearned(true);
        existing.setLearnedDate(earlier);
        existing.setNextReviewDate(TODAY.plusDays(10));
        when(userWordProgressRepository.findByUser_IdAndWord_Id(USER_ID, 5L))
                .thenReturn(Optional.of(existing));

        VocabWordResponse second = vocabWordService.markAsLearned(5L);
        assertThat(second.isLearned()).isTrue();
        assertThat(second.learnedDate()).isEqualTo(earlier);
        assertThat(second.nextReviewDate()).isEqualTo(TODAY.plusDays(10));
        verify(userWordProgressRepository, times(2)).save(any(UserWordProgress.class));
    }

    private VocabWord vocabWord(Long id, Chapter chapter, String german, String article, String english, boolean custom) {
        VocabWord word = new VocabWord();
        word.setId(id);
        word.setChapter(chapter);
        word.setGermanWord(german);
        word.setArticle(article);
        word.setPartOfSpeech(PartOfSpeech.NOUN);
        word.setEnglishMeaning(english);
        word.setCustom(custom);
        return word;
    }

    private ImportWordItem wordItem(String german, String article, PartOfSpeech pos, String english) {
        return new ImportWordItem(german, article, null, pos, null, english, null, null);
    }
}
