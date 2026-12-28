package com.netzwerk.vocab.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.dto.StatsResponse;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class ExportService {

    private static final String CSV_HEADER =
            "chapterNumber,germanWord,article,pluralForm,partOfSpeech,englishMeaning," +
                    "isLearned,learnedDate,correctCount,incorrectCount,lastPracticedAt," +
                    "easeFactor,intervalDays,repetitions,nextReviewDate";

    private final CurrentUserService currentUserService;
    private final UserWordProgressRepository userWordProgressRepository;
    private final VocabWordRepository vocabWordRepository;
    private final StatsService statsService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public ExportService(
            CurrentUserService currentUserService,
            UserWordProgressRepository userWordProgressRepository,
            VocabWordRepository vocabWordRepository,
            StatsService statsService,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        this.currentUserService = currentUserService;
        this.userWordProgressRepository = userWordProgressRepository;
        this.vocabWordRepository = vocabWordRepository;
        this.statsService = statsService;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public byte[] exportJson(Long userId) {
        StatsResponse summary = statsService.getStats();
        List<ExportWordRow> words = loadUserWordRows(userId);
        ExportPayload payload = new ExportPayload(Instant.now(clock).toString(), summary, words);
        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize progress export to JSON", ex);
        }
    }

    public byte[] exportCsv(Long userId) {
        List<ExportWordRow> rows = loadUserWordRows(userId);
        StringBuilder sb = new StringBuilder(CSV_HEADER.length() + rows.size() * 96);
        sb.append(CSV_HEADER).append("\r\n");

        for (ExportWordRow row : rows) {
            sb.append(row.chapterNumber()).append(',')
                    .append(escapeCsvText(row.germanWord())).append(',')
                    .append(escapeCsvText(row.article())).append(',')
                    .append(escapeCsvText(row.pluralForm())).append(',')
                    .append(escapeCsvText(row.partOfSpeech())).append(',')
                    .append(escapeCsvText(row.englishMeaning())).append(',')
                    .append(escapeCsvText(String.valueOf(row.isLearned()))).append(',')
                    .append(escapeCsvText(row.learnedDate())).append(',')
                    .append(row.correctCount()).append(',')
                    .append(row.incorrectCount()).append(',')
                    .append(escapeCsvText(row.lastPracticedAt())).append(',')
                    .append(row.easeFactor()).append(',')
                    .append(row.intervalDays()).append(',')
                    .append(row.repetitions()).append(',')
                    .append(escapeCsvText(row.nextReviewDate()))
                    .append("\r\n");
        }

        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    public Long getCurrentUserId() {
        return currentUserService.getCurrentUserId();
    }

    private List<ExportWordRow> loadUserWordRows(Long userId) {
        // UserWordProgressRepository exposes findLearnedAll (JOIN FETCH word + chapter).
        return userWordProgressRepository.findLearnedAll(userId).stream()
                .map(ExportService::toRow)
                .toList();
    }

    private static ExportWordRow toRow(UserWordProgress progress) {
        VocabWord word = progress.getWord();
        return new ExportWordRow(
                word.getChapter().getChapterNumber(),
                word.getGermanWord(),
                word.getArticle(),
                word.getPluralForm(),
                word.getPartOfSpeech() != null ? word.getPartOfSpeech().name() : null,
                word.getEnglishMeaning(),
                progress.isLearned(),
                progress.getLearnedDate() != null ? progress.getLearnedDate().toString() : null,
                progress.getCorrectCount(),
                progress.getIncorrectCount(),
                progress.getLastPracticedAt() != null ? progress.getLastPracticedAt().toString() : null,
                progress.getEaseFactor(),
                progress.getIntervalDays(),
                progress.getRepetitions(),
                progress.getNextReviewDate() != null ? progress.getNextReviewDate().toString() : null
        );
    }

    static String neutralizeFormulaInjection(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }
        char first = value.charAt(0);
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
            return "'" + value;
        }
        return value;
    }

    static String escapeCsvText(String rawValue) {
        if (rawValue == null || rawValue.isEmpty()) {
            return "";
        }
        String safe = neutralizeFormulaInjection(rawValue);
        boolean needsQuoting = safe.indexOf(',') >= 0
                || safe.indexOf('"') >= 0
                || safe.indexOf('\n') >= 0
                || safe.indexOf('\r') >= 0;
        if (!needsQuoting) {
            return safe;
        }
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }

    public record ExportPayload(
            String exportedAt,
            StatsResponse summary,
            List<ExportWordRow> words
    ) {
    }

    public record ExportWordRow(
            int chapterNumber,
            String germanWord,
            String article,
            String pluralForm,
            String partOfSpeech,
            String englishMeaning,
            boolean isLearned,
            String learnedDate,
            int correctCount,
            int incorrectCount,
            String lastPracticedAt,
            double easeFactor,
            int intervalDays,
            int repetitions,
            String nextReviewDate
    ) {
    }
}
