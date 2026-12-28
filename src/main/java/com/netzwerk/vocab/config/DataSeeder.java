package com.netzwerk.vocab.config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.dto.ImportChapterSeed;
import com.netzwerk.vocab.dto.ImportWordItem;
import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.repository.ChapterRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);
    private static final String SEED_RESOURCE_PATH = "data/vocab-seed.json";
    private static final int BATCH_SIZE = 500;
    private static final String INSERT_WORD_SQL = """
            INSERT INTO vocab_words (
                chapter_id, german_word, article, plural_form, part_of_speech,
                verb_forms, english_meaning, example_de, example_en, is_custom
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private final ChapterRepository chapterRepository;
    private final VocabWordRepository vocabWordRepository;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    public DataSeeder(
            ChapterRepository chapterRepository,
            VocabWordRepository vocabWordRepository,
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper
    ) {
        this.chapterRepository = chapterRepository;
        this.vocabWordRepository = vocabWordRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (chapterRepository.count() > 0 || vocabWordRepository.count() > 0) {
            log.info("Skipping vocabulary seed: database already contains chapters/words.");
            return;
        }

        List<ImportChapterSeed> chapterSeeds = readSeedFile();
        int totalChapters = 0;
        List<SeedWordRow> allWordRows = new ArrayList<>();

        for (ImportChapterSeed chapterSeed : chapterSeeds) {
            Chapter chapter = new Chapter(
                    chapterSeed.chapterNumber(),
                    chapterSeed.sublevel(),
                    chapterSeed.title(),
                    chapterSeed.topicSummary()
            );
            Chapter savedChapter = chapterRepository.save(chapter);
            totalChapters++;

            for (ImportWordItem item : chapterSeed.words()) {
                allWordRows.add(new SeedWordRow(savedChapter.getId(), item));
            }
        }

        batchInsertWords(allWordRows);
        log.info("Seeded {} chapters and {} vocabulary words from classpath:{}.",
                totalChapters, allWordRows.size(), SEED_RESOURCE_PATH);
    }

    private void batchInsertWords(List<SeedWordRow> rows) {
        for (int start = 0; start < rows.size(); start += BATCH_SIZE) {
            List<SeedWordRow> chunk = rows.subList(start, Math.min(start + BATCH_SIZE, rows.size()));
            jdbcTemplate.batchUpdate(INSERT_WORD_SQL, chunk, chunk.size(), (ps, row) -> {
                ImportWordItem item = row.item();
                ps.setLong(1, row.chapterId());
                ps.setString(2, item.germanWord());
                setNullableString(ps, 3, item.article());
                setNullableString(ps, 4, item.pluralForm());
                ps.setString(5, item.partOfSpeech().name());
                setNullableString(ps, 6, item.verbForms());
                ps.setString(7, item.englishMeaning());
                setNullableString(ps, 8, item.exampleDe());
                setNullableString(ps, 9, item.exampleEn());
                ps.setBoolean(10, false);
            });
        }
    }

    private static void setNullableString(java.sql.PreparedStatement ps, int index, String value)
            throws java.sql.SQLException {
        if (value == null) {
            ps.setNull(index, Types.VARCHAR);
        } else {
            ps.setString(index, value);
        }
    }

    private List<ImportChapterSeed> readSeedFile() {
        ClassPathResource resource = new ClassPathResource(SEED_RESOURCE_PATH);
        try (InputStream inputStream = resource.getInputStream()) {
            return objectMapper.readValue(inputStream, new TypeReference<>() {
            });
        } catch (IOException e) {
            throw new UncheckedIOException("Failed to read seed file: " + SEED_RESOURCE_PATH, e);
        }
    }

    private record SeedWordRow(Long chapterId, ImportWordItem item) {
    }
}
