package com.netzwerk.vocab;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.config.DataSeeder;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.repository.ChapterRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import org.junit.jupiter.api.Test;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.context.ActiveProfiles;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
class DataSeedValidationTest {

    private static final int EXPECTED_CHAPTERS = 12;
    private static final int EXPECTED_WORDS = 1956;
    private static final Set<String> VALID_NOUN_ARTICLES = Set.of("der", "die", "das", "der/die", "der/das", "die/das");

    @Autowired
    private ChapterRepository chapterRepository;

    @Autowired
    private VocabWordRepository vocabWordRepository;

    @Autowired
    private DataSeeder dataSeeder;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private Flyway flyway;

    @Autowired
    private Clock clock;

    @Test
    void vocabSeedJsonPassesStrictSchemaValidation() throws IOException {
        JsonNode root;
        try (InputStream is = new ClassPathResource("data/vocab-seed.json").getInputStream()) {
            root = objectMapper.readTree(is);
        }

        assertThat(root.isArray()).isTrue();
        assertThat(root).hasSize(EXPECTED_CHAPTERS);

        Set<String> seenKeys = new HashSet<>();
        int totalWords = 0;

        for (int i = 0; i < EXPECTED_CHAPTERS; i++) {
            JsonNode chapter = root.get(i);
            int expectedChapterNumber = i + 1;
            String expectedSublevel = expectedChapterNumber <= 6 ? "A1.1" : "A1.2";

            assertThat(chapter.get("chapterNumber").asInt()).isEqualTo(expectedChapterNumber);
            assertThat(chapter.get("sublevel").asText()).isEqualTo(expectedSublevel);
            assertThat(chapter.get("title").asText()).isNotBlank();
            assertThat(chapter.get("topicSummary").asText()).isNotBlank();

            JsonNode words = chapter.get("words");
            assertThat(words.isArray()).isTrue();
            assertThat(words).isNotEmpty();

            for (JsonNode word : words) {
                String germanWord = textOrNull(word, "germanWord");
                String englishMeaning = textOrNull(word, "englishMeaning");
                String article = textOrNull(word, "article");
                String pluralForm = textOrNull(word, "pluralForm");
                String verbForms = textOrNull(word, "verbForms");
                String exampleDe = textOrNull(word, "exampleDe");
                String exampleEn = textOrNull(word, "exampleEn");
                String posRaw = textOrNull(word, "partOfSpeech");

                assertThat(germanWord).as("Ch.%d germanWord", expectedChapterNumber).isNotBlank();
                assertThat(englishMeaning).as("Ch.%d %s englishMeaning", expectedChapterNumber, germanWord).isNotBlank();

                String dedupeKey = expectedChapterNumber + "::" + germanWord.trim().toLowerCase(Locale.ROOT);
                assertThat(seenKeys.add(dedupeKey))
                        .as("Duplicate word key: %s", dedupeKey)
                        .isTrue();

                PartOfSpeech pos = PartOfSpeech.valueOf(posRaw);
                if (pos == PartOfSpeech.NOUN) {
                    if (article != null) {
                        assertThat(VALID_NOUN_ARTICLES)
                                .as("Ch.%d %s article '%s'", expectedChapterNumber, germanWord, article)
                                .contains(article);
                    }
                } else {
                    assertThat(article)
                            .as("Non-noun Ch.%d %s (%s) must have null article", expectedChapterNumber, germanWord, pos)
                            .isNull();
                }

                for (String field : new String[]{germanWord, englishMeaning, article, pluralForm, verbForms, exampleDe, exampleEn}) {
                    if (field != null) {
                        assertThat(field)
                                .as("Leftover pipe in Ch.%d %s: %s", expectedChapterNumber, germanWord, field)
                                .doesNotContain("|");
                    }
                }

                totalWords++;
            }
        }

        assertThat(totalWords).isEqualTo(EXPECTED_WORDS);
    }

    @Test
    void springContextAppliesFlywayAndSeedsH2IdempotentlyWithIsCustomFalse() {
        MigrationInfo[] applied = flyway.info().applied();
        assertThat(applied).isNotEmpty();
        assertThat(applied)
                .anySatisfy(info -> assertThat(info.getVersion().getVersion()).isEqualTo("1"))
                .anySatisfy(info -> assertThat(info.getVersion().getVersion()).isEqualTo("2"));

        assertThat(chapterRepository.count()).isEqualTo(EXPECTED_CHAPTERS);
        assertThat(vocabWordRepository.count()).isEqualTo(EXPECTED_WORDS);
        assertThat(vocabWordRepository.findAll())
                .allMatch(word -> !word.isCustom(), "All seeded words must have isCustom == false");

        dataSeeder.run();

        assertThat(chapterRepository.count()).isEqualTo(EXPECTED_CHAPTERS);
        assertThat(vocabWordRepository.count()).isEqualTo(EXPECTED_WORDS);
        assertThat(clock.getZone()).isEqualTo(ZoneId.of("Asia/Kolkata"));
        assertThat(vocabWordRepository.findAll())
                .extracting(VocabWord::isCustom)
                .containsOnly(false);
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            return null;
        }
        return value.asText();
    }
}
