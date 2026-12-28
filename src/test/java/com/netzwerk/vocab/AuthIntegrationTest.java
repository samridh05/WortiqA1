package com.netzwerk.vocab;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.dto.ChangePasswordRequest;
import com.netzwerk.vocab.dto.CreateWordRequest;
import com.netzwerk.vocab.dto.ForgotPasswordRequest;
import com.netzwerk.vocab.dto.LoginRequest;
import com.netzwerk.vocab.dto.PracticeSubmitRequest;
import com.netzwerk.vocab.dto.RegisterRequest;
import com.netzwerk.vocab.dto.ResetPasswordRequest;
import com.netzwerk.vocab.dto.UpdateProfileRequest;
import com.netzwerk.vocab.dto.VerifyOtpRequest;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.PasswordResetOtp;
import com.netzwerk.vocab.entity.QuestionType;
import com.netzwerk.vocab.repository.AiUsageDailyRepository;
import com.netzwerk.vocab.repository.DailyWordRepository;
import com.netzwerk.vocab.repository.PasswordResetOtpRepository;
import com.netzwerk.vocab.repository.PracticeAttemptRepository;
import com.netzwerk.vocab.repository.UserRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.service.EmailService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthIntegrationTest {

    private static final Pattern OTP_PATTERN = Pattern.compile("\\b(\\d{6})\\b");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private DailyWordRepository dailyWordRepository;

    @Autowired
    private PracticeAttemptRepository practiceAttemptRepository;

    @Autowired
    private UserWordProgressRepository userWordProgressRepository;

    @Autowired
    private PasswordResetOtpRepository passwordResetOtpRepository;

    @Autowired
    private AiUsageDailyRepository aiUsageDailyRepository;

    @Autowired
    private VocabWordRepository vocabWordRepository;

    @Autowired
    private UserRepository userRepository;

    @AfterEach
    void cleanUpTestRecords() {
        practiceAttemptRepository.deleteAll();
        dailyWordRepository.deleteAll();
        userWordProgressRepository.deleteAll();
        passwordResetOtpRepository.deleteAll();
        aiUsageDailyRepository.deleteAll();
        vocabWordRepository.findAll().stream()
                .filter(word -> word.isCustom())
                .forEach(vocabWordRepository::delete);
        userRepository.deleteAll();
    }

    @Test
    void healthEndpointIsPublicAndReportsSeededCounts() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value("ok"))
                .andExpect(jsonPath("$.chapters").value(12))
                .andExpect(jsonPath("$.words").value(1956));
    }

    @Test
    void unauthenticatedChaptersReturns401JsonErrorResponse() throws Exception {
        mockMvc.perform(get("/api/chapters"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.timestamp").isNotEmpty());
    }

    @Test
    void errorEndpointIsNotBlockedWith401AuthenticationRequired() throws Exception {
        MvcResult result = mockMvc.perform(get("/error"))
                .andReturn();
        assertThat(result.getResponse().getStatus()).isNotEqualTo(401);
    }

    @Test
    void endToEndAuthIsolationSharedCustomWordsAndGroupStats() throws Exception {
        // 1. Register User A & User B (no invite code), login, and verify /api/auth/me.
        register("alice@example.com", "Alice", "Password123!");
        register("bob@example.com", "Bob", "Password456!");

        String tokenA = loginAndGetToken("ALICE@example.com", "Password123!");
        String tokenB = loginAndGetToken("bob@example.com", "Password456!");

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("alice@example.com"))
                .andExpect(jsonPath("$.displayName").value("Alice"));

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("bob@example.com"))
                .andExpect(jsonPath("$.displayName").value("Bob"));

        // 2. Pick a seeded word from chapter 1 and verify User A learning/practicing does not affect User B.
        MvcResult chapter1Result = mockMvc.perform(get("/api/words")
                        .param("chapterNumber", "1")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode chapter1Words = objectMapper.readTree(chapter1Result.getResponse().getContentAsString());
        assertThat(chapter1Words.isArray()).isTrue();
        assertThat(chapter1Words.size()).isGreaterThan(0);

        JsonNode seededWord = chapter1Words.get(0);
        long seededWordId = seededWord.get("id").asLong();
        String seededMeaning = seededWord.get("englishMeaning").asText();
        assertThat(seededWord.get("isCustom").asBoolean()).isFalse();

        // User A learns word X, fetches daily word, and submits a practice attempt.
        mockMvc.perform(post("/api/words/{id}/learn", seededWordId)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isLearned").value(true))
                .andExpect(jsonPath("$.nextReviewDate").isNotEmpty());

        // Learned status cannot be undone via POST /api/words/{id}/unlearn (endpoint removed -> 404).
        mockMvc.perform(post("/api/words/{id}/unlearn", seededWordId)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Re-marking as learned stays learned (idempotent).
        mockMvc.perform(post("/api/words/{id}/learn", seededWordId)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isLearned").value(true));

        mockMvc.perform(get("/api/learn/daily")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ASSIGNED"))
                .andExpect(jsonPath("$.word.id").isNumber());

        PracticeSubmitRequest submitRequest = new PracticeSubmitRequest(
                seededWordId, QuestionType.DE_TO_EN, seededMeaning
        );
        mockMvc.perform(post("/api/practice/submit")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(submitRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.word.correctCount").value(1))
                .andExpect(jsonPath("$.word.repetitions").value(1))
                .andExpect(jsonPath("$.word.intervalDays").value(1));

        // Verify User A stats reflect learning & practice.
        mockMvc.perform(get("/api/stats").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalLearned").value(1))
                .andExpect(jsonPath("$.learnedToday").value(1))
                .andExpect(jsonPath("$.totalAttempts").value(1))
                .andExpect(jsonPath("$.correctAttempts").value(1))
                .andExpect(jsonPath("$.accuracyPercent").value(100.0));

        // Verify User B still sees 0 learned, word X unlearned, and own independent stats.
        mockMvc.perform(get("/api/stats").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalLearned").value(0))
                .andExpect(jsonPath("$.learnedToday").value(0))
                .andExpect(jsonPath("$.totalAttempts").value(0))
                .andExpect(jsonPath("$.correctAttempts").value(0))
                .andExpect(jsonPath("$.accuracyPercent").value(0.0));

        MvcResult bobWordsResult = mockMvc.perform(get("/api/words")
                        .param("chapterNumber", "1")
                        .param("learned", "true")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(objectMapper.readTree(bobWordsResult.getResponse().getContentAsString())).isEmpty();

        MvcResult bobAllCh1Result = mockMvc.perform(get("/api/words")
                        .param("chapterNumber", "1")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode bobCh1Word = findById(objectMapper.readTree(bobAllCh1Result.getResponse().getContentAsString()), seededWordId);
        assertThat(bobCh1Word).isNotNull();
        assertThat(bobCh1Word.get("isLearned").asBoolean()).isFalse();

        // Multi-chapter filter GET /api/words?chapters=1,2 returns only chapters 1 and 2.
        MvcResult multiChResult = mockMvc.perform(get("/api/words")
                        .param("chapters", "1,2")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode multiChWords = objectMapper.readTree(multiChResult.getResponse().getContentAsString());
        assertThat(multiChWords.size()).isGreaterThan(bobAllCh1Result.getResponse().getContentAsString().isEmpty() ? 0 : objectMapper.readTree(bobAllCh1Result.getResponse().getContentAsString()).size());
        for (JsonNode w : multiChWords) {
            assertThat(w.get("chapterNumber").asInt()).isIn(1, 2);
        }

        // 3. Shared custom words: User A creates, User B views, PUT edit is rejected (405), delete seeded (400), delete custom (204).
        CreateWordRequest createCustom = new CreateWordRequest(
                1, "Lernfreund", "der", "-e", PartOfSpeech.NOUN, null, "study buddy",
                "Mein Lernfreund hilft mir.", "My study buddy helps me."
        );
        MvcResult createResult = mockMvc.perform(post("/api/words")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createCustom)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.isCustom").value(true))
                .andExpect(jsonPath("$.germanWord").value("Lernfreund"))
                .andReturn();
        long customWordId = objectMapper.readTree(createResult.getResponse().getContentAsString()).get("id").asLong();

        // User B sees User A's custom word.
        MvcResult bobSeesCustom = mockMvc.perform(get("/api/words")
                        .param("chapterNumber", "1")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode foundCustom = findById(objectMapper.readTree(bobSeesCustom.getResponse().getContentAsString()), customWordId);
        assertThat(foundCustom).isNotNull();
        assertThat(foundCustom.get("germanWord").asText()).isEqualTo("Lernfreund");

        // Editing words (custom or seeded) via PUT /api/words/{id} is rejected (405 Method Not Allowed).
        CreateWordRequest attemptedEdit = new CreateWordRequest(
                1, "Lernpartner", "der", "-", PartOfSpeech.NOUN, null, "study partner",
                "Wir sind Lernpartner.", "We are study partners."
        );
        mockMvc.perform(put("/api/words/{id}", customWordId)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(attemptedEdit)))
                .andExpect(status().isMethodNotAllowed());
        mockMvc.perform(put("/api/words/{id}", seededWordId)
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(attemptedEdit)))
                .andExpect(status().isMethodNotAllowed());

        // Deleting a seeded PDF word returns 400.
        mockMvc.perform(delete("/api/words/{id}", seededWordId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // Deleting the custom word returns 204 even if referenced by progress/attempts.
        mockMvc.perform(post("/api/words/{id}/learn", customWordId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/words/{id}", customWordId)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNoContent());

        // 4. GET /api/stats/group returns both users sorted by totalLearned DESC without email or passwordHash.
        MvcResult groupResult = mockMvc.perform(get("/api/stats/group")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andReturn();
        String rawGroupJson = groupResult.getResponse().getContentAsString();
        assertThat(rawGroupJson)
                .doesNotContain("\"email\"")
                .doesNotContain("\"passwordHash\"")
                .doesNotContain("alice@example.com")
                .doesNotContain("bob@example.com");

        JsonNode group = objectMapper.readTree(rawGroupJson);
        assertThat(group).hasSize(2);
        assertThat(group.get(0).get("displayName").asText()).isEqualTo("Alice");
        assertThat(group.get(0).get("totalLearned").asLong()).isEqualTo(1L);
        assertThat(group.get(0).get("accuracyPercent").asDouble()).isEqualTo(100.0);
        assertThat(group.get(1).get("displayName").asText()).isEqualTo("Bob");
        assertThat(group.get(1).get("totalLearned").asLong()).isZero();
    }

    @Test
    void otpForgotVerifyAndResetPasswordEndToEndStoresHashAndUpdatesCredentials() throws Exception {
        register("resetme@example.com", "ResetUser", "OldPass123!");

        Logger emailLogger = (Logger) LoggerFactory.getLogger(EmailService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        emailLogger.addAppender(appender);
        String otp;
        try {
            mockMvc.perform(post("/api/auth/forgot-password")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new ForgotPasswordRequest("resetme@example.com"))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").isNotEmpty());

            otp = extractOtpFromLogs(appender.list);
        } finally {
            emailLogger.detachAppender(appender);
            appender.stop();
        }

        assertThat(otp).matches("\\d{6}");

        // Confirm DB stores a 64-char SHA-256 hex hash and never the raw OTP.
        List<PasswordResetOtp> records = passwordResetOtpRepository.findAll();
        assertThat(records).hasSize(1);
        assertThat(records.get(0).getOtpHash()).hasSize(64).isNotEqualTo(otp);
        assertThat(records.get(0).isUsed()).isFalse();

        mockMvc.perform(post("/api/auth/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyOtpRequest("resetme@example.com", otp))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ResetPasswordRequest("resetme@example.com", otp, "NewPass456!"))))
                .andExpect(status().isOk());

        // OTP is marked used.
        assertThat(passwordResetOtpRepository.findAll().get(0).isUsed()).isTrue();

        // New password works, old password fails.
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("resetme@example.com", "OldPass123!"))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("resetme@example.com", "NewPass456!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void profileUpdateAndChangePasswordWorkEndToEnd() throws Exception {
        register("samridh@example.com", "Samridh", "PassWord123!");
        register("friend@example.com", "Friend", "PassWord123!");
        String token = loginAndGetToken("samridh@example.com", "PassWord123!");

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("samridh"))
                .andExpect(jsonPath("$.hasPassword").value(true))
                .andExpect(jsonPath("$.authProvider").value("LOCAL"));

        // Taken username returns 409 Conflict
        mockMvc.perform(put("/api/auth/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateProfileRequest("Samridh S", "friend"))))
                .andExpect(status().isConflict());

        // Valid update returns updated displayName and normalized lowercase username
        mockMvc.perform(put("/api/auth/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateProfileRequest("Samridh S", "Samridh_A1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Samridh S"))
                .andExpect(jsonPath("$.username").value("samridh_a1"));

        // Wrong current password returns 400 (not 401)
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangePasswordRequest("WrongPass123", "BetterPass999!"))))
                .andExpect(status().isBadRequest());

        // Valid password change updates credentials
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangePasswordRequest("PassWord123!", "BetterPass999!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.hasPassword").value(true));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("samridh@example.com", "BetterPass999!"))))
                .andExpect(status().isOk());
    }

    private void register(String email, String displayName, String password) throws Exception {
        RegisterRequest req = new RegisterRequest(email, displayName, password);
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(email));
    }

    private String loginAndGetToken(String email, String password) throws Exception {
        LoginRequest req = new LoginRequest(email, password);
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }

    private static String extractOtpFromLogs(List<ILoggingEvent> events) {
        for (ILoggingEvent event : events) {
            String msg = event.getFormattedMessage();
            if (msg.contains("DEV OTP")) {
                Matcher matcher = OTP_PATTERN.matcher(msg);
                if (matcher.find()) {
                    return matcher.group(1);
                }
            }
        }
        throw new AssertionError("Expected DEV OTP log message from EmailService");
    }

    private static JsonNode findById(JsonNode array, long id) {
        for (JsonNode node : array) {
            if (node.get("id").asLong() == id) {
                return node;
            }
        }
        return null;
    }
}
