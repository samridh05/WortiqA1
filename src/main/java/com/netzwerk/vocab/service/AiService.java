package com.netzwerk.vocab.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.dto.AiExampleResponse;
import com.netzwerk.vocab.dto.AiExplainRequest;
import com.netzwerk.vocab.dto.AiExplainResponse;
import com.netzwerk.vocab.entity.AiUsageDaily;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.exception.AiUnavailableException;
import com.netzwerk.vocab.exception.RateLimitExceededException;
import com.netzwerk.vocab.exception.ResourceNotFoundException;
import com.netzwerk.vocab.repository.AiUsageDailyRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;

@Service
public class AiService {

    private static final Logger log = LoggerFactory.getLogger(AiService.class);
    private static final int MAX_EXAMPLE_LENGTH = 500;

    private static final String EXPLAIN_SYSTEM_PROMPT =
            "You are a concise, encouraging German A1 vocabulary tutor for English speakers. "
                    + "Give a clear 1 to 2 sentence explanation in English explaining why the correct answer is right "
                    + "(focusing on article/gender, meaning, spelling/umlaut, or verb form as relevant). "
                    + "Do not use markdown formatting, bullet lists, or greetings.";

    private static final String EXAMPLE_SYSTEM_PROMPT =
            "You generate natural German A1 example sentences for vocabulary flashcards. "
                    + "Respond with STRICT JSON only, no markdown, no code fences, and no extra text, using this exact schema: "
                    + "{\"exampleDe\":\"...\",\"exampleEn\":\"...\"}. "
                    + "The German sentence must be short, simple A1 level, and use the exact vocabulary word naturally. "
                    + "The English field must be an accurate English translation.";

    private final ObjectProvider<ChatClient.Builder> chatClientBuilderProvider;
    private final VocabWordRepository vocabWordRepository;
    private final AiUsageDailyRepository aiUsageDailyRepository;
    private final CurrentUserService currentUserService;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final String aiApiKey;
    private final int dailyLimit;

    public AiService(
            ObjectProvider<ChatClient.Builder> chatClientBuilderProvider,
            VocabWordRepository vocabWordRepository,
            AiUsageDailyRepository aiUsageDailyRepository,
            CurrentUserService currentUserService,
            ObjectMapper objectMapper,
            Clock clock,
            @Value("${app.ai.api-key:}") String aiApiKey,
            @Value("${app.ai.daily-limit:30}") int dailyLimit
    ) {
        this.chatClientBuilderProvider = chatClientBuilderProvider;
        this.vocabWordRepository = vocabWordRepository;
        this.aiUsageDailyRepository = aiUsageDailyRepository;
        this.currentUserService = currentUserService;
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.aiApiKey = aiApiKey;
        this.dailyLimit = dailyLimit;
    }

    @Transactional
    public AiExplainResponse explainWrongAnswer(AiExplainRequest req) {
        VocabWord word = vocabWordRepository.findById(req.wordId())
                .orElseThrow(() -> new ResourceNotFoundException("Word not found: " + req.wordId()));

        ChatClient chatClient = requireChatClient();

        AppUser user = currentUserService.getCurrentUser();
        LocalDate today = LocalDate.now(clock);
        int remaining = consumeDailyQuota(user, today);

        String userPrompt = buildExplainPrompt(word, req);
        String explanation;
        try {
            explanation = chatClient.prompt()
                    .system(EXPLAIN_SYSTEM_PROMPT)
                    .user(userPrompt)
                    .call()
                    .content();
        } catch (RuntimeException ex) {
            log.warn("AI tutor request failed for wordId={}: {}", word.getId(), ex.getClass().getSimpleName());
            throw new AiUnavailableException("AI tutor is temporarily unavailable. Please try again shortly.", ex);
        }

        if (explanation == null || explanation.isBlank()) {
            throw new AiUnavailableException("AI tutor is temporarily unavailable. Please try again shortly.");
        }

        return new AiExplainResponse(explanation.trim(), remaining);
    }

    @Transactional
    public AiExampleResponse generateExample(Long wordId) {
        VocabWord word = vocabWordRepository.findById(wordId)
                .orElseThrow(() -> new ResourceNotFoundException("Word not found: " + wordId));

        AppUser user = currentUserService.getCurrentUser();
        LocalDate today = LocalDate.now(clock);

        if (word.getExampleDe() != null && !word.getExampleDe().isBlank()) {
            return new AiExampleResponse(
                    word.getId(),
                    word.getExampleDe(),
                    word.getExampleEn(),
                    true,
                    getRemainingQuota(user.getId(), today)
            );
        }

        ChatClient chatClient = requireChatClient();
        int remaining = consumeDailyQuota(user, today);

        String userPrompt = buildExamplePrompt(word);
        String rawResponse;
        try {
            rawResponse = chatClient.prompt()
                    .system(EXAMPLE_SYSTEM_PROMPT)
                    .user(userPrompt)
                    .call()
                    .content();
        } catch (RuntimeException ex) {
            log.warn("AI example generation failed for wordId={}: {}", word.getId(), ex.getClass().getSimpleName());
            throw new AiUnavailableException("AI example generator is temporarily unavailable. Please try again shortly.", ex);
        }

        ExamplePair parsed = parseExampleResponse(rawResponse);
        String exampleDe = truncate(parsed.exampleDe(), MAX_EXAMPLE_LENGTH);
        String exampleEn = truncate(parsed.exampleEn(), MAX_EXAMPLE_LENGTH);

        word.setExampleDe(exampleDe);
        word.setExampleEn(exampleEn);
        vocabWordRepository.save(word);

        return new AiExampleResponse(word.getId(), exampleDe, exampleEn, false, remaining);
    }

    private ChatClient requireChatClient() {
        if (aiApiKey == null || aiApiKey.isBlank() || "disabled".equalsIgnoreCase(aiApiKey.trim())) {
            throw new AiUnavailableException("AI assistant is not configured on this server.");
        }
        ChatClient.Builder builder = chatClientBuilderProvider != null
                ? chatClientBuilderProvider.getIfAvailable()
                : null;
        if (builder == null) {
            throw new AiUnavailableException("AI assistant is not configured on this server.");
        }
        return builder.build();
    }

    private int consumeDailyQuota(AppUser user, LocalDate today) {
        AiUsageDaily usage = aiUsageDailyRepository
                .findByUser_IdAndUsageDate(user.getId(), today)
                .orElseGet(() -> new AiUsageDaily(user, today, 0));

        if (usage.getRequestCount() >= dailyLimit) {
            throw new RateLimitExceededException(
                    "Daily AI limit reached (" + dailyLimit + " requests/day). Try again tomorrow."
            );
        }

        usage.setRequestCount(usage.getRequestCount() + 1);
        aiUsageDailyRepository.save(usage);
        return Math.max(0, dailyLimit - usage.getRequestCount());
    }

    private int getRemainingQuota(Long userId, LocalDate today) {
        int used = aiUsageDailyRepository
                .findByUser_IdAndUsageDate(userId, today)
                .map(AiUsageDaily::getRequestCount)
                .orElse(0);
        return Math.max(0, dailyLimit - used);
    }

    private String buildExplainPrompt(VocabWord word, AiExplainRequest req) {
        StringBuilder sb = new StringBuilder();
        sb.append("Vocabulary entry:\n");
        sb.append("- German word: ").append(nullSafe(word.getGermanWord())).append('\n');
        sb.append("- Article: ").append(orNone(word.getArticle())).append('\n');
        sb.append("- Plural form: ").append(orNone(word.getPluralForm())).append('\n');
        sb.append("- Verb forms: ").append(orNone(word.getVerbForms())).append('\n');
        sb.append("- English meaning: ").append(nullSafe(word.getEnglishMeaning())).append('\n');
        sb.append("Quiz attempt:\n");
        sb.append("- Question type: ").append(req.questionType().name()).append('\n');
        sb.append("- Selected answer: ").append(req.selectedAnswer().trim()).append('\n');
        sb.append("- Correct answer: ").append(req.correctAnswer().trim()).append('\n');
        sb.append("Explain in 1-2 short English sentences why the correct answer is right.");
        return sb.toString();
    }

    private String buildExamplePrompt(VocabWord word) {
        StringBuilder sb = new StringBuilder();
        sb.append("Generate one short German A1 example sentence and its English translation for:\n");
        sb.append("- German word: ").append(nullSafe(word.getGermanWord())).append('\n');
        sb.append("- Article: ").append(orNone(word.getArticle())).append('\n');
        sb.append("- Plural form: ").append(orNone(word.getPluralForm())).append('\n');
        sb.append("- Verb forms: ").append(orNone(word.getVerbForms())).append('\n');
        sb.append("- English meaning: ").append(nullSafe(word.getEnglishMeaning())).append('\n');
        sb.append("Return strict JSON: {\"exampleDe\":\"...\",\"exampleEn\":\"...\"}");
        return sb.toString();
    }

    private ExamplePair parseExampleResponse(String rawResponse) {
        if (rawResponse == null || rawResponse.isBlank()) {
            throw new AiUnavailableException("AI example generator returned an empty response.");
        }

        String cleaned = stripCodeFences(rawResponse.trim());
        int start = cleaned.indexOf('{');
        int end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) {
            cleaned = cleaned.substring(start, end + 1);
        }

        try {
            JsonNode root = objectMapper.readTree(cleaned);
            String exampleDe = root.path("exampleDe").asText("").trim();
            String exampleEn = root.path("exampleEn").asText("").trim();
            if (exampleDe.isBlank() || exampleEn.isBlank()) {
                throw new AiUnavailableException("AI example generator returned an incomplete response.");
            }
            return new ExamplePair(exampleDe, exampleEn);
        } catch (JsonProcessingException ex) {
            log.warn("Failed to parse AI example JSON response");
            throw new AiUnavailableException("AI example generator returned an invalid response.", ex);
        }
    }

    private String stripCodeFences(String text) {
        String trimmed = text.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline >= 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            } else {
                trimmed = trimmed.substring(3);
            }
            int closingFence = trimmed.lastIndexOf("```");
            if (closingFence >= 0) {
                trimmed = trimmed.substring(0, closingFence);
            }
        }
        return trimmed.trim();
    }

    private String truncate(String value, int maxLength) {
        if (value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength).trim();
    }

    private String nullSafe(String value) {
        return value == null ? "" : value.trim();
    }

    private String orNone(String value) {
        return (value == null || value.isBlank()) ? "none" : value.trim();
    }

    private record ExamplePair(String exampleDe, String exampleEn) {
    }
}
