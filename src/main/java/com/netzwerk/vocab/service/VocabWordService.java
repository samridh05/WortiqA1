package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.CreateWordRequest;
import com.netzwerk.vocab.dto.ImportChapterSeed;
import com.netzwerk.vocab.dto.ImportResponse;
import com.netzwerk.vocab.dto.ImportWordItem;
import com.netzwerk.vocab.dto.VocabWordResponse;
import com.netzwerk.vocab.entity.Chapter;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class VocabWordService {

    private final VocabWordRepository vocabWordRepository;
    private final ChapterRepository chapterRepository;
    private final UserWordProgressRepository userWordProgressRepository;
    private final DailyWordRepository dailyWordRepository;
    private final PracticeAttemptRepository practiceAttemptRepository;
    private final CurrentUserService currentUserService;
    private final Clock clock;

    public VocabWordService(
            VocabWordRepository vocabWordRepository,
            ChapterRepository chapterRepository,
            UserWordProgressRepository userWordProgressRepository,
            DailyWordRepository dailyWordRepository,
            PracticeAttemptRepository practiceAttemptRepository,
            CurrentUserService currentUserService,
            Clock clock
    ) {
        this.vocabWordRepository = vocabWordRepository;
        this.chapterRepository = chapterRepository;
        this.userWordProgressRepository = userWordProgressRepository;
        this.dailyWordRepository = dailyWordRepository;
        this.practiceAttemptRepository = practiceAttemptRepository;
        this.currentUserService = currentUserService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<VocabWordResponse> getWords(Integer chapterNumber, Boolean learned) {
        return getWords(chapterNumber, null, learned);
    }

    @Transactional(readOnly = true)
    public List<VocabWordResponse> getWords(Integer chapterNumber, List<Integer> chapters, Boolean learned) {
        Long userId = currentUserService.getCurrentUserId();
        List<Integer> normalizedChapters = chapters == null
                ? List.of()
                : chapters.stream().filter(Objects::nonNull).distinct().toList();

        List<VocabWord> words;
        if (!normalizedChapters.isEmpty()) {
            if (chapterNumber != null) {
                if (!normalizedChapters.contains(chapterNumber)) {
                    return List.of();
                }
                words = vocabWordRepository.findByChapterFilter(chapterNumber);
            } else {
                words = vocabWordRepository.findByChapters(normalizedChapters);
            }
        } else {
            words = vocabWordRepository.findByChapterFilter(chapterNumber);
        }
        if (words.isEmpty()) {
            return List.of();
        }

        List<Long> wordIds = words.stream().map(VocabWord::getId).toList();
        Map<Long, UserWordProgress> progressByWordId = userWordProgressRepository
                .findByUser_IdAndWord_IdIn(userId, wordIds)
                .stream()
                .collect(Collectors.toMap(p -> p.getWord().getId(), Function.identity()));

        return words.stream()
                .filter(word -> {
                    if (learned == null) {
                        return true;
                    }
                    UserWordProgress progress = progressByWordId.get(word.getId());
                    boolean isLearned = progress != null && progress.isLearned();
                    return learned == isLearned;
                })
                .map(word -> VocabWordResponse.from(word, progressByWordId.get(word.getId())))
                .toList();
    }

    @Transactional
    public VocabWordResponse createWord(CreateWordRequest request) {
        String germanWord = request.germanWord().trim();
        String englishMeaning = request.englishMeaning().trim();

        Chapter chapter = chapterRepository.findByChapterNumber(request.chapterNumber())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Chapter not found: " + request.chapterNumber()
                ));

        if (vocabWordRepository.existsByChapter_ChapterNumberAndGermanWordIgnoreCase(
                request.chapterNumber(), germanWord
        )) {
            throw new DuplicateWordException(
                    "Word '" + germanWord + "' already exists in chapter " + request.chapterNumber()
            );
        }

        VocabWord word = new VocabWord();
        word.setChapter(chapter);
        word.setGermanWord(germanWord);
        word.setArticle(trimToNull(request.article()));
        word.setPluralForm(trimToNull(request.pluralForm()));
        word.setPartOfSpeech(request.partOfSpeech());
        word.setVerbForms(trimToNull(request.verbForms()));
        word.setEnglishMeaning(englishMeaning);
        word.setExampleDe(trimToNull(request.exampleDe()));
        word.setExampleEn(trimToNull(request.exampleEn()));
        word.setCustom(true);

        VocabWord saved = vocabWordRepository.save(word);
        return VocabWordResponse.from(saved, null);
    }

    @Transactional
    public void deleteWord(Long id) {
        VocabWord word = vocabWordRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Word not found: " + id));

        if (!word.isCustom()) {
            throw new BadRequestException("Seeded Netzwerk neu A1 words cannot be deleted.");
        }

        dailyWordRepository.deleteByWord_Id(id);
        practiceAttemptRepository.deleteByWord_Id(id);
        userWordProgressRepository.deleteByWord_Id(id);
        vocabWordRepository.delete(word);
    }

    @Transactional
    public ImportResponse importChapters(List<ImportChapterSeed> seeds) {
        if (seeds == null) {
            throw new BadRequestException("Import payload must not be null");
        }
        if (seeds.isEmpty()) {
            return new ImportResponse(0, 0);
        }

        Map<Integer, Chapter> chapterCache = new HashMap<>();
        Set<Integer> newlyCreatedChapters = new HashSet<>();
        Set<WordKey> seenKeys = new HashSet<>();

        int insertedCount = 0;
        int skippedCount = 0;

        for (ImportChapterSeed seed : seeds) {
            if (seed == null || seed.chapterNumber() == null) {
                throw new BadRequestException("Each chapter seed must include a chapterNumber");
            }
            if (seed.words() == null) {
                throw new BadRequestException("Chapter " + seed.chapterNumber() + " seed must include a words list");
            }

            Integer chapterNumber = seed.chapterNumber();
            Chapter chapter = chapterCache.get(chapterNumber);
            if (chapter == null) {
                Optional<Chapter> existing = chapterRepository.findByChapterNumber(chapterNumber);
                if (existing.isPresent()) {
                    chapter = existing.get();
                } else {
                    if (!hasText(seed.sublevel()) || !hasText(seed.title())) {
                        throw new BadRequestException(
                                "Chapter " + chapterNumber + " does not exist; sublevel and title are required to create it"
                        );
                    }
                    Chapter created = new Chapter(
                            chapterNumber,
                            seed.sublevel().trim(),
                            seed.title().trim(),
                            trimToNull(seed.topicSummary())
                    );
                    chapter = chapterRepository.save(created);
                    newlyCreatedChapters.add(chapterNumber);
                }
                chapterCache.put(chapterNumber, chapter);
            }

            boolean chapterExistedInDb = !newlyCreatedChapters.contains(chapterNumber);

            for (ImportWordItem item : seed.words()) {
                if (item == null || !hasText(item.germanWord()) || !hasText(item.englishMeaning())
                        || item.partOfSpeech() == null) {
                    throw new BadRequestException(
                            "Each word in chapter " + chapterNumber
                                    + " must have non-blank germanWord, englishMeaning, and partOfSpeech"
                    );
                }

                String germanWord = item.germanWord().trim();
                WordKey key = new WordKey(chapterNumber, germanWord.toLowerCase(Locale.ROOT));

                if (!seenKeys.add(key)) {
                    skippedCount++;
                    continue;
                }

                if (chapterExistedInDb && vocabWordRepository.existsByChapter_ChapterNumberAndGermanWordIgnoreCase(
                        chapterNumber, germanWord
                )) {
                    skippedCount++;
                    continue;
                }

                VocabWord word = new VocabWord();
                word.setChapter(chapter);
                word.setGermanWord(germanWord);
                word.setArticle(trimToNull(item.article()));
                word.setPluralForm(trimToNull(item.pluralForm()));
                word.setPartOfSpeech(item.partOfSpeech());
                word.setVerbForms(trimToNull(item.verbForms()));
                word.setEnglishMeaning(item.englishMeaning().trim());
                word.setExampleDe(trimToNull(item.exampleDe()));
                word.setExampleEn(trimToNull(item.exampleEn()));
                word.setCustom(true);

                vocabWordRepository.save(word);
                insertedCount++;
            }
        }

        return new ImportResponse(insertedCount, skippedCount);
    }

    @Transactional
    public VocabWordResponse markAsLearned(Long id) {
        VocabWord word = vocabWordRepository.findByIdWithChapter(id)
                .orElseThrow(() -> new ResourceNotFoundException("Word not found: " + id));

        Long userId = currentUserService.getCurrentUserId();
        UserWordProgress progress = userWordProgressRepository.findByUser_IdAndWord_Id(userId, id)
                .orElseGet(() -> new UserWordProgress(currentUserService.getCurrentUser(), word));

        Sm2Scheduler.markLearned(progress, LocalDate.now(clock));
        userWordProgressRepository.save(progress);

        return VocabWordResponse.from(word, progress);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private record WordKey(Integer chapterNumber, String normalizedGermanWord) {
    }
}
