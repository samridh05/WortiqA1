package com.netzwerk.vocab.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.dto.StatsResponse;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExportServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-28T10:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.now(FIXED_CLOCK);
    private static final LocalDateTime NOW = LocalDateTime.now(FIXED_CLOCK);
    private static final Long USER_ID = 42L;

    @Mock
    private UserWordProgressRepository userWordProgressRepository;

    @Mock
    private VocabWordRepository vocabWordRepository;

    @Mock
    private StatsService statsService;

    private ObjectMapper objectMapper;
    private ExportService exportService;
    private AppUser user;
    private Chapter chapter;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        CurrentUserService currentUserService = new CurrentUserService(null) {
            @Override
            public Long getCurrentUserId() {
                return USER_ID;
            }
        };
        exportService = new ExportService(
                currentUserService,
                userWordProgressRepository,
                vocabWordRepository,
                statsService,
                objectMapper,
                FIXED_CLOCK
        );
        user = new AppUser("alice@example.com", "Alice", "hash", NOW);
        user.setId(USER_ID);
        chapter = new Chapter(1, "A1.1", "Guten Tag", "Greetings");
        chapter.setId(1L);
    }

    @Test
    void exportJsonIsScopedToCallerAndContainsSummaryAndWords() throws Exception {
        UserWordProgress progress = makeProgress(1L, "Tisch", "der", "table");
        StatsResponse summary = new StatsResponse(1956L, 1L, 1L, 0L, 0L, 3L, 2L, 66.67);
        when(statsService.getStats()).thenReturn(summary);
        when(userWordProgressRepository.findLearnedAll(USER_ID)).thenReturn(List.of(progress));

        byte[] bytes = exportService.exportJson(USER_ID);
        JsonNode root = objectMapper.readTree(bytes);

        assertThat(root.get("exportedAt").asText()).isEqualTo(FIXED_INSTANT.toString());
        assertThat(root.get("summary").get("totalLearned").asLong()).isEqualTo(1L);
        assertThat(root.get("words")).hasSize(1);
        assertThat(root.get("words").get(0).get("germanWord").asText()).isEqualTo("Tisch");
        assertThat(root.get("words").get(0).get("isLearned").asBoolean()).isTrue();
        verify(userWordProgressRepository).findLearnedAll(USER_ID);
    }

    @Test
    void exportCsvEscapesRfc4180AndNeutralizesFormulaInjectionWhileKeepingNumbersRaw() {
        UserWordProgress tricky = makeProgress(1L, "hello, \"world\"\nnext", "der", "=SUM(A1:A2)");
        UserWordProgress plus = makeProgress(2L, "+cmd|'/C calc'", null, "@IMPORTXML");
        UserWordProgress minus = makeProgress(3L, "-1+1", "die", "normal");
        when(userWordProgressRepository.findLearnedAll(USER_ID)).thenReturn(List.of(tricky, plus, minus));

        String csv = new String(exportService.exportCsv(USER_ID), StandardCharsets.UTF_8);
        verify(userWordProgressRepository).findLearnedAll(USER_ID);

        assertThat(csv).startsWith("chapterNumber,germanWord,article,pluralForm,partOfSpeech,englishMeaning,");
        assertThat(csv).contains("\"hello, \"\"world\"\"\nnext\"");
        assertThat(csv).contains("'=SUM(A1:A2)");
        assertThat(csv).contains("'+cmd|'/C calc'");
        assertThat(csv).contains("'@IMPORTXML");
        assertThat(csv).contains("'-1+1");
        // Verify numeric columns remain raw (chapterNumber=1, correctCount=2, incorrectCount=1, easeFactor=2.5, intervalDays=6, repetitions=2)
        assertThat(csv).contains(",2,1," + NOW + ",2.5,6,2,");
        assertThat(csv).startsWith("chapterNumber,");
        assertThat(csv).contains("\r\n1,");
    }

    private UserWordProgress makeProgress(Long id, String german, String article, String english) {
        VocabWord w = new VocabWord();
        w.setId(id);
        w.setChapter(chapter);
        w.setGermanWord(german);
        w.setArticle(article);
        w.setPartOfSpeech(PartOfSpeech.NOUN);
        w.setEnglishMeaning(english);

        UserWordProgress p = new UserWordProgress(user, w);
        p.setLearned(true);
        p.setLearnedDate(TODAY);
        p.setCorrectCount(2);
        p.setIncorrectCount(1);
        p.setLastPracticedAt(NOW);
        p.setEaseFactor(2.5);
        p.setIntervalDays(6);
        p.setRepetitions(2);
        p.setNextReviewDate(TODAY.plusDays(6));
        return p;
    }
}
