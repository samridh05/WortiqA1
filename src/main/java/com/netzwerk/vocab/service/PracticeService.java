package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.PracticeSubmitRequest;
import com.netzwerk.vocab.dto.PracticeSubmitResponse;
import com.netzwerk.vocab.dto.QuizQuestionResponse;
import com.netzwerk.vocab.dto.QuizResponse;
import com.netzwerk.vocab.dto.VocabWordResponse;
import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.PracticeAttempt;
import com.netzwerk.vocab.entity.QuestionType;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.exception.BadRequestException;
import com.netzwerk.vocab.exception.ResourceNotFoundException;
import com.netzwerk.vocab.repository.PracticeAttemptRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Random;
import java.util.Set;

@Service
public class PracticeService {

    private static final Set<String> SINGLE_ARTICLES = Set.of("der", "die", "das");
    private static final Set<String> VALID_SCOPES = Set.of("ALL", "YESTERDAY", "DUE", "WEAK");
    private static final Set<String> VALID_TYPES = Set.of(
            "MIXED", "DE_TO_EN", "EN_TO_DE", "ARTICLE", "EN_TO_DE_TYPED"
    );
    private static final List<String> ARTICLE_OPTIONS = List.of("der", "die", "das");
    private static final int OPTION_COUNT = 4;
    private static final int MAX_LIMIT = 100;
    private static final int DISTRACTOR_SAMPLE_SIZE = 150;

    private final VocabWordRepository vocabWordRepository;
    private final UserWordProgressRepository userWordProgressRepository;
    private final PracticeAttemptRepository practiceAttemptRepository;
    private final CurrentUserService currentUserService;
    private final Clock clock;
    private final Random random;

    @Autowired
    public PracticeService(
            VocabWordRepository vocabWordRepository,
            UserWordProgressRepository userWordProgressRepository,
            PracticeAttemptRepository practiceAttemptRepository,
            CurrentUserService currentUserService,
            Clock clock
    ) {
        this(
                vocabWordRepository,
                userWordProgressRepository,
                practiceAttemptRepository,
                currentUserService,
                clock,
                new Random()
        );
    }

    public PracticeService(
            VocabWordRepository vocabWordRepository,
            UserWordProgressRepository userWordProgressRepository,
            PracticeAttemptRepository practiceAttemptRepository,
            CurrentUserService currentUserService,
            Clock clock,
            Random random
    ) {
        this.vocabWordRepository = vocabWordRepository;
        this.userWordProgressRepository = userWordProgressRepository;
        this.practiceAttemptRepository = practiceAttemptRepository;
        this.currentUserService = currentUserService;
        this.clock = clock;
        this.random = random;
    }

    public static boolean isArticleEligible(VocabWord word) {
        if (word == null || word.getPartOfSpeech() != PartOfSpeech.NOUN || word.getArticle() == null) {
            return false;
        }
        String normalizedArticle = word.getArticle().trim().toLowerCase(Locale.ROOT);
        if (!SINGLE_ARTICLES.contains(normalizedArticle)) {
            return false;
        }
        return !"(Pl.)".equalsIgnoreCase(trimOrNull(word.getPluralForm()));
    }

    public static String formatGermanDisplay(VocabWord word) {
        String german = word.getGermanWord().trim();
        if (word.getPartOfSpeech() == PartOfSpeech.NOUN && hasText(word.getArticle())) {
            return word.getArticle().trim() + " " + german;
        }
        return german;
    }

    public static String getCorrectAnswer(VocabWord word, QuestionType type) {
        return switch (type) {
            case DE_TO_EN -> word.getEnglishMeaning().trim();
            case EN_TO_DE, EN_TO_DE_TYPED -> formatGermanDisplay(word);
            case ARTICLE -> word.getArticle().trim().toLowerCase(Locale.ROOT);
        };
    }

    public static String getPrompt(VocabWord word, QuestionType type) {
        return switch (type) {
            case DE_TO_EN -> formatGermanDisplay(word);
            case EN_TO_DE, EN_TO_DE_TYPED -> word.getEnglishMeaning().trim();
            case ARTICLE -> word.getGermanWord().trim();
        };
    }

    public static boolean matchesTypedAnswer(VocabWord word, String selectedAnswer) {
        if (word == null || selectedAnswer == null) {
            return false;
        }
        String normalizedSelected = normalizeTyped(selectedAnswer);
        if (normalizedSelected.isEmpty()) {
            return false;
        }
        String transliteratedSelected = transliterateGerman(normalizedSelected);

        Set<String> validAnswers = new HashSet<>();
        validAnswers.add(normalizeTyped(formatGermanDisplay(word)));

        if (word.getPartOfSpeech() == PartOfSpeech.NOUN
                && hasText(word.getArticle())
                && word.getArticle().contains("/")) {
            String germanWord = word.getGermanWord().trim();
            for (String part : word.getArticle().split("/")) {
                String trimmedPart = part.trim();
                if (!trimmedPart.isEmpty()) {
                    validAnswers.add(normalizeTyped(trimmedPart + " " + germanWord));
                }
            }
        }

        for (String candidate : validAnswers) {
            String transliteratedCandidate = transliterateGerman(candidate);
            if (normalizedSelected.equals(candidate)
                    || normalizedSelected.equals(transliteratedCandidate)
                    || transliteratedSelected.equals(candidate)
                    || transliteratedSelected.equals(transliteratedCandidate)) {
                return true;
            }
        }
        return false;
    }

    @Transactional(readOnly = true)
    public QuizResponse generateQuiz(String scopeParam, List<Integer> chapters, String typeParam, int limit) {
        String scope = normalizeScope(scopeParam);
        String type = normalizeType(typeParam);
        validateLimit(limit);

        Long userId = currentUserService.getCurrentUserId();
        QuestionType fixedType = "MIXED".equals(type) ? null : QuestionType.valueOf(type);
        List<Integer> normalizedChapters = chapters == null
                ? List.of()
                : chapters.stream().filter(Objects::nonNull).distinct().toList();
        boolean hasChapterFilter = !normalizedChapters.isEmpty();
        LocalDate today = LocalDate.now(clock);

        List<UserWordProgress> pool = switch (scope) {
            case "YESTERDAY" -> {
                LocalDate yesterday = today.minusDays(1);
                yield new ArrayList<>(hasChapterFilter
                        ? userWordProgressRepository.findLearnedByDateAndChapters(userId, yesterday, normalizedChapters)
                        : userWordProgressRepository.findLearnedByDate(userId, yesterday));
            }
            case "DUE" -> new ArrayList<>(hasChapterFilter
                    ? userWordProgressRepository.findDueByChapters(userId, today, normalizedChapters)
                    : userWordProgressRepository.findDue(userId, today));
            case "WEAK" -> new ArrayList<>(hasChapterFilter
                    ? userWordProgressRepository.findWeakByChapters(userId, normalizedChapters)
                    : userWordProgressRepository.findWeak(userId));
            default -> new ArrayList<>(hasChapterFilter
                    ? userWordProgressRepository.findLearnedByChapters(userId, normalizedChapters)
                    : userWordProgressRepository.findLearnedAll(userId));
        };

        if (fixedType == QuestionType.ARTICLE) {
            pool.removeIf(progress -> !isArticleEligible(progress.getWord()));
        }

        if (pool.isEmpty()) {
            String emptyReason = switch (scope) {
                case "YESTERDAY" -> "NO_WORDS_YESTERDAY";
                case "DUE" -> "NO_DUE_WORDS";
                case "WEAK" -> "NO_WEAK_WORDS";
                default -> "NO_LEARNED_WORDS";
            };
            return new QuizResponse(List.of(), 0, emptyReason);
        }

        int totalAvailable = pool.size();
        // Keep WEAK ordered by worst accuracy first (SQL order) before slicing to limit.
        if (!"WEAK".equals(scope)) {
            Collections.shuffle(pool, random);
        }
        List<UserWordProgress> selectedProgress = pool.subList(0, Math.min(limit, pool.size()));

        List<VocabWord> distractorPool =
                (fixedType == QuestionType.ARTICLE || fixedType == QuestionType.EN_TO_DE_TYPED)
                        ? List.of()
                        : fetchDistractorSample();

        List<QuizQuestionResponse> questions = new ArrayList<>(selectedProgress.size());
        for (UserWordProgress progress : selectedProgress) {
            VocabWord word = progress.getWord();
            QuestionType questionType = fixedType != null ? fixedType : pickMixedQuestionType(word);
            String prompt = getPrompt(word, questionType);
            List<String> options = buildOptions(word, questionType, distractorPool);
            questions.add(new QuizQuestionResponse(
                    word.getId(),
                    word.getChapter().getChapterNumber(),
                    questionType,
                    prompt,
                    options,
                    word.getPartOfSpeech()
            ));
        }

        return new QuizResponse(questions, totalAvailable, null);
    }

    @Transactional
    public PracticeSubmitResponse submitAnswer(PracticeSubmitRequest request) {
        Long userId = currentUserService.getCurrentUserId();
        Optional<UserWordProgress> progressOpt =
                userWordProgressRepository.findByUser_IdAndWord_IdWithWordAndChapter(userId, request.wordId());

        if (progressOpt.isEmpty()) {
            if (!vocabWordRepository.existsById(request.wordId())) {
                throw new ResourceNotFoundException("Vocab word not found with id: " + request.wordId());
            }
            throw new BadRequestException("Practice mode only accepts learned words.");
        }

        UserWordProgress progress = progressOpt.get();
        if (!progress.isLearned()) {
            throw new BadRequestException("Practice mode only accepts learned words.");
        }

        VocabWord word = progress.getWord();
        if (request.questionType() == QuestionType.ARTICLE && !isArticleEligible(word)) {
            throw new BadRequestException("ARTICLE questions are only supported for single-article singular nouns.");
        }

        String correctAnswer = getCorrectAnswer(word, request.questionType());
        boolean isCorrect = request.questionType() == QuestionType.EN_TO_DE_TYPED
                ? matchesTypedAnswer(word, request.selectedAnswer())
                : request.selectedAnswer().trim().equalsIgnoreCase(correctAnswer.trim());

        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        practiceAttemptRepository.save(
                new PracticeAttempt(currentUserService.getCurrentUser(), word, request.questionType(), isCorrect, now)
        );

        if (isCorrect) {
            progress.setCorrectCount(progress.getCorrectCount() + 1);
        } else {
            progress.setIncorrectCount(progress.getIncorrectCount() + 1);
        }
        progress.setLastPracticedAt(now);
        Sm2Scheduler.applyReview(progress, isCorrect, today);
        userWordProgressRepository.save(progress);

        return new PracticeSubmitResponse(isCorrect, correctAnswer, VocabWordResponse.from(progress));
    }

    private List<VocabWord> fetchDistractorSample() {
        long totalWords = vocabWordRepository.count();
        int samplePage = 0;
        if (totalWords > DISTRACTOR_SAMPLE_SIZE) {
            int totalPages = (int) ((totalWords + DISTRACTOR_SAMPLE_SIZE - 1) / DISTRACTOR_SAMPLE_SIZE);
            samplePage = random.nextInt(totalPages);
        }
        List<VocabWord> sample = new ArrayList<>(vocabWordRepository.findDistractorSample(
                PageRequest.of(samplePage, DISTRACTOR_SAMPLE_SIZE)
        ));
        if (samplePage > 0 && sample.size() < DISTRACTOR_SAMPLE_SIZE) {
            sample.addAll(vocabWordRepository.findDistractorSample(
                    PageRequest.of(samplePage - 1, DISTRACTOR_SAMPLE_SIZE)
            ));
        }
        return sample;
    }

    private QuestionType pickMixedQuestionType(VocabWord word) {
        List<QuestionType> eligibleTypes = new ArrayList<>(3);
        eligibleTypes.add(QuestionType.DE_TO_EN);
        eligibleTypes.add(QuestionType.EN_TO_DE);
        if (isArticleEligible(word)) {
            eligibleTypes.add(QuestionType.ARTICLE);
        }
        return eligibleTypes.get(random.nextInt(eligibleTypes.size()));
    }

    private List<String> buildOptions(VocabWord target, QuestionType questionType, List<VocabWord> allWords) {
        if (questionType == QuestionType.ARTICLE) {
            return ARTICLE_OPTIONS;
        }
        if (questionType == QuestionType.EN_TO_DE_TYPED) {
            return List.of();
        }

        String correctAnswer = getCorrectAnswer(target, questionType);
        List<String> options = new ArrayList<>(OPTION_COUNT);
        Set<String> seenLower = new HashSet<>();
        options.add(correctAnswer);
        seenLower.add(correctAnswer.toLowerCase(Locale.ROOT));

        List<VocabWord> samePosCandidates = new ArrayList<>();
        List<VocabWord> otherPosCandidates = new ArrayList<>();
        for (VocabWord candidate : allWords) {
            if (isSameWord(target, candidate)) {
                continue;
            }
            if (candidate.getPartOfSpeech() == target.getPartOfSpeech()) {
                samePosCandidates.add(candidate);
            } else {
                otherPosCandidates.add(candidate);
            }
        }

        addUniqueDistractors(options, seenLower, samePosCandidates, questionType);
        if (options.size() < OPTION_COUNT) {
            addUniqueDistractors(options, seenLower, otherPosCandidates, questionType);
        }

        Collections.shuffle(options, random);
        return options;
    }

    private void addUniqueDistractors(
            List<String> options,
            Set<String> seenLower,
            List<VocabWord> candidates,
            QuestionType questionType
    ) {
        Collections.shuffle(candidates, random);
        for (VocabWord candidate : candidates) {
            if (options.size() >= OPTION_COUNT) {
                break;
            }
            String optionText = getCorrectAnswer(candidate, questionType);
            if (!hasText(optionText)) {
                continue;
            }
            String normalized = optionText.toLowerCase(Locale.ROOT);
            if (seenLower.add(normalized)) {
                options.add(optionText);
            }
        }
    }

    private static boolean isSameWord(VocabWord target, VocabWord candidate) {
        if (target == candidate) {
            return true;
        }
        return target.getId() != null && target.getId().equals(candidate.getId());
    }

    private static String normalizeScope(String scopeParam) {
        String normalized = scopeParam == null ? "ALL" : scopeParam.trim().toUpperCase(Locale.ROOT);
        if (!VALID_SCOPES.contains(normalized)) {
            throw new BadRequestException("Invalid scope '" + scopeParam + "'. Allowed values: ALL, YESTERDAY, DUE, WEAK.");
        }
        return normalized;
    }

    private static String normalizeType(String typeParam) {
        String normalized = typeParam == null ? "MIXED" : typeParam.trim().toUpperCase(Locale.ROOT);
        if (!VALID_TYPES.contains(normalized)) {
            throw new BadRequestException(
                    "Invalid type '" + typeParam + "'. Allowed values: MIXED, DE_TO_EN, EN_TO_DE, ARTICLE, EN_TO_DE_TYPED.");
        }
        return normalized;
    }

    private static String normalizeTyped(String value) {
        return value.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static String transliterateGerman(String value) {
        return value
                .replace("ä", "ae")
                .replace("ö", "oe")
                .replace("ü", "ue")
                .replace("ß", "ss");
    }

    private static void validateLimit(int limit) {
        if (limit < 1 || limit > MAX_LIMIT) {
            throw new BadRequestException("limit must be between 1 and " + MAX_LIMIT + ".");
        }
    }

    private static boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }

    private static String trimOrNull(String value) {
        return value == null ? null : value.trim();
    }
}
