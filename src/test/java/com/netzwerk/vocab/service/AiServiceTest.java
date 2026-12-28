package com.netzwerk.vocab.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.dto.AiExampleResponse;
import com.netzwerk.vocab.dto.AiExplainRequest;
import com.netzwerk.vocab.dto.AiExplainResponse;
import com.netzwerk.vocab.entity.AiUsageDaily;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.QuestionType;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.exception.AiUnavailableException;
import com.netzwerk.vocab.exception.RateLimitExceededException;
import com.netzwerk.vocab.repository.AiUsageDailyRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-28T10:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.now(FIXED_CLOCK);
    private static final LocalDateTime NOW = LocalDateTime.now(FIXED_CLOCK);
    private static final Long USER_ID = 7L;

    @Mock
    private ObjectProvider<ChatClient.Builder> chatClientBuilderProvider;

    @Mock
    private ChatClient.Builder chatClientBuilder;

    @Mock
    private ChatClient chatClient;

    @Mock
    private ChatClient.ChatClientRequestSpec requestSpec;

    @Mock
    private ChatClient.CallResponseSpec callResponseSpec;

    @Mock
    private VocabWordRepository vocabWordRepository;

    @Mock
    private AiUsageDailyRepository aiUsageDailyRepository;

    private CurrentUserService currentUserService;
    private AppUser user;
    private VocabWord word;

    @BeforeEach
    void setUp() {
        user = new AppUser("secret-email@example.com", "AliceSecretName", "hash", NOW);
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

        Chapter chapter = new Chapter(1, "A1.1", "Guten Tag", "Greetings");
        chapter.setId(1L);
        word = new VocabWord();
        word.setId(10L);
        word.setChapter(chapter);
        word.setGermanWord("Tisch");
        word.setArticle("der");
        word.setPluralForm("-e");
        word.setPartOfSpeech(PartOfSpeech.NOUN);
        word.setEnglishMeaning("table");
        word.setExampleDe(null);
        word.setExampleEn(null);
    }

    @Test
    void blankOrDisabledApiKeyThrowsAiUnavailableWithoutBurningQuota() {
        when(vocabWordRepository.findById(10L)).thenReturn(Optional.of(word));

        AiService blankService = new AiService(
                chatClientBuilderProvider, vocabWordRepository, aiUsageDailyRepository,
                currentUserService, new ObjectMapper(), FIXED_CLOCK, "   ", 30
        );
        AiService disabledService = new AiService(
                chatClientBuilderProvider, vocabWordRepository, aiUsageDailyRepository,
                currentUserService, new ObjectMapper(), FIXED_CLOCK, "disabled", 30
        );

        AiExplainRequest req = new AiExplainRequest(10L, QuestionType.ARTICLE, "die", "der");

        assertThatThrownBy(() -> blankService.explainWrongAnswer(req))
                .isInstanceOf(AiUnavailableException.class);
        assertThatThrownBy(() -> disabledService.explainWrongAnswer(req))
                .isInstanceOf(AiUnavailableException.class);
        assertThatThrownBy(() -> blankService.generateExample(10L))
                .isInstanceOf(AiUnavailableException.class);
        assertThatThrownBy(() -> disabledService.generateExample(10L))
                .isInstanceOf(AiUnavailableException.class);

        verify(aiUsageDailyRepository, never()).save(any());
        verify(chatClientBuilderProvider, never()).getIfAvailable();
    }

    @Test
    void cachedDbExampleReturnsImmediatelyWithoutCallingAiOrBurningQuota() {
        word.setExampleDe("Der Tisch ist groß.");
        word.setExampleEn("The table is big.");
        when(vocabWordRepository.findById(10L)).thenReturn(Optional.of(word));
        when(aiUsageDailyRepository.findByUser_IdAndUsageDate(USER_ID, TODAY))
                .thenReturn(Optional.of(new AiUsageDaily(user, TODAY, 5)));

        AiService aiService = new AiService(
                chatClientBuilderProvider, vocabWordRepository, aiUsageDailyRepository,
                currentUserService, new ObjectMapper(), FIXED_CLOCK, "disabled", 30
        );

        AiExampleResponse response = aiService.generateExample(10L);

        assertThat(response.cached()).isTrue();
        assertThat(response.wordId()).isEqualTo(10L);
        assertThat(response.exampleDe()).isEqualTo("Der Tisch ist groß.");
        assertThat(response.exampleEn()).isEqualTo("The table is big.");
        assertThat(response.remainingDailyQuota()).isEqualTo(25);
        verify(aiUsageDailyRepository, never()).save(any());
        verify(chatClientBuilderProvider, never()).getIfAvailable();
        verify(vocabWordRepository, never()).save(any());
    }

    @Test
    void dailyQuotaLimitThrowsRateLimitExceeded() {
        when(vocabWordRepository.findById(10L)).thenReturn(Optional.of(word));
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(chatClientBuilder);
        when(chatClientBuilder.build()).thenReturn(chatClient);
        when(aiUsageDailyRepository.findByUser_IdAndUsageDate(USER_ID, TODAY))
                .thenReturn(Optional.of(new AiUsageDaily(user, TODAY, 30)));

        AiService aiService = new AiService(
                chatClientBuilderProvider, vocabWordRepository, aiUsageDailyRepository,
                currentUserService, new ObjectMapper(), FIXED_CLOCK, "nvapi-test-key", 30
        );

        AiExplainRequest req = new AiExplainRequest(10L, QuestionType.ARTICLE, "die", "der");

        assertThatThrownBy(() -> aiService.explainWrongAnswer(req))
                .isInstanceOf(RateLimitExceededException.class)
                .hasMessageContaining("30");
        assertThatThrownBy(() -> aiService.generateExample(10L))
                .isInstanceOf(RateLimitExceededException.class);

        verify(aiUsageDailyRepository, never()).save(any());
        verify(chatClient, never()).prompt();
    }

    @Test
    void generateExampleParsesFencedJsonPersistsToWordAndConsumesQuota() {
        stubChatClient("```json\n{\"exampleDe\":\"Der Tisch steht hier.\",\"exampleEn\":\"The table stands here.\"}\n```");
        when(vocabWordRepository.findById(10L)).thenReturn(Optional.of(word));
        when(aiUsageDailyRepository.findByUser_IdAndUsageDate(USER_ID, TODAY)).thenReturn(Optional.empty());
        when(aiUsageDailyRepository.save(any(AiUsageDaily.class))).thenAnswer(inv -> inv.getArgument(0));
        when(vocabWordRepository.save(any(VocabWord.class))).thenAnswer(inv -> inv.getArgument(0));

        AiService aiService = new AiService(
                chatClientBuilderProvider, vocabWordRepository, aiUsageDailyRepository,
                currentUserService, new ObjectMapper(), FIXED_CLOCK, "nvapi-test-key", 30
        );

        AiExampleResponse response = aiService.generateExample(10L);

        assertThat(response.cached()).isFalse();
        assertThat(response.exampleDe()).isEqualTo("Der Tisch steht hier.");
        assertThat(response.exampleEn()).isEqualTo("The table stands here.");
        assertThat(response.remainingDailyQuota()).isEqualTo(29);
        assertThat(word.getExampleDe()).isEqualTo("Der Tisch steht hier.");
        assertThat(word.getExampleEn()).isEqualTo("The table stands here.");
        verify(vocabWordRepository).save(word);
        verify(aiUsageDailyRepository).save(any(AiUsageDaily.class));
    }

    @Test
    void explainWrongAnswerPromptContainsZeroUserPii() {
        ArgumentCaptor<String> userPromptCaptor = ArgumentCaptor.forClass(String.class);
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(chatClientBuilder);
        when(chatClientBuilder.build()).thenReturn(chatClient);
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.system(anyString())).thenReturn(requestSpec);
        when(requestSpec.user(userPromptCaptor.capture())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.content()).thenReturn("Tisch is masculine, so it takes the article der.");

        when(vocabWordRepository.findById(10L)).thenReturn(Optional.of(word));
        when(aiUsageDailyRepository.findByUser_IdAndUsageDate(USER_ID, TODAY)).thenReturn(Optional.empty());
        when(aiUsageDailyRepository.save(any(AiUsageDaily.class))).thenAnswer(inv -> inv.getArgument(0));

        AiService aiService = new AiService(
                chatClientBuilderProvider, vocabWordRepository, aiUsageDailyRepository,
                currentUserService, new ObjectMapper(), FIXED_CLOCK, "nvapi-test-key", 30
        );

        AiExplainResponse response = aiService.explainWrongAnswer(
                new AiExplainRequest(10L, QuestionType.ARTICLE, "die", "der")
        );

        assertThat(response.explanation()).contains("masculine");
        assertThat(response.remainingDailyQuota()).isEqualTo(29);

        String sentPrompt = userPromptCaptor.getValue();
        assertThat(sentPrompt)
                .contains("Tisch")
                .doesNotContain("secret-email@example.com")
                .doesNotContain("AliceSecretName")
                .doesNotContain(String.valueOf(USER_ID));
    }

    private void stubChatClient(String responseContent) {
        when(chatClientBuilderProvider.getIfAvailable()).thenReturn(chatClientBuilder);
        when(chatClientBuilder.build()).thenReturn(chatClient);
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.system(anyString())).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.content()).thenReturn(responseContent);
    }
}
