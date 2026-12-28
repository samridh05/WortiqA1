package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.DailyWordResponse;
import com.netzwerk.vocab.dto.VocabWordResponse;
import com.netzwerk.vocab.entity.DailyWord;
import com.netzwerk.vocab.entity.UserWordProgress;
import com.netzwerk.vocab.entity.VocabWord;
import com.netzwerk.vocab.repository.DailyWordRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Random;

@Service
public class LearnService {

    private final DailyWordRepository dailyWordRepository;
    private final VocabWordRepository vocabWordRepository;
    private final UserWordProgressRepository userWordProgressRepository;
    private final CurrentUserService currentUserService;
    private final Clock clock;
    private final Random random;

    @Autowired
    public LearnService(
            DailyWordRepository dailyWordRepository,
            VocabWordRepository vocabWordRepository,
            UserWordProgressRepository userWordProgressRepository,
            CurrentUserService currentUserService,
            Clock clock
    ) {
        this(dailyWordRepository, vocabWordRepository, userWordProgressRepository, currentUserService, clock, new Random());
    }

    public LearnService(
            DailyWordRepository dailyWordRepository,
            VocabWordRepository vocabWordRepository,
            UserWordProgressRepository userWordProgressRepository,
            CurrentUserService currentUserService,
            Clock clock,
            Random random
    ) {
        this.dailyWordRepository = dailyWordRepository;
        this.vocabWordRepository = vocabWordRepository;
        this.userWordProgressRepository = userWordProgressRepository;
        this.currentUserService = currentUserService;
        this.clock = clock;
        this.random = random;
    }

    @Transactional
    public DailyWordResponse getDailyWord(List<Integer> chapters) {
        List<Integer> normalizedChapters = normalizeChapters(chapters);
        boolean hasFilter = !normalizedChapters.isEmpty();
        LocalDate today = LocalDate.now(clock);
        Long userId = currentUserService.getCurrentUserId();

        Optional<DailyWord> existingOpt = dailyWordRepository.findByUser_IdAndAssignedDateWithWord(userId, today);
        boolean existingIsLearned = false;
        if (existingOpt.isPresent()) {
            VocabWord existingWord = existingOpt.get().getWord();
            Optional<UserWordProgress> progressOpt =
                    userWordProgressRepository.findByUser_IdAndWord_Id(userId, existingWord.getId());
            existingIsLearned = progressOpt.map(UserWordProgress::isLearned).orElse(false);
            boolean inRequestedChapters = !hasFilter
                    || normalizedChapters.contains(existingWord.getChapter().getChapterNumber());
            if (inRequestedChapters) {
                return DailyWordResponse.assigned(VocabWordResponse.from(existingWord, progressOpt.orElse(null)));
            }
        }

        List<VocabWord> candidates = findUnlearned(userId, normalizedChapters);
        if (candidates.isEmpty()) {
            return DailyWordResponse.allLearned();
        }

        VocabWord chosen = candidates.get(random.nextInt(candidates.size()));
        if (existingOpt.isPresent()) {
            // Preserve today's already-learned DailyWord when the user switches to a different chapter scope.
            if (!existingIsLearned) {
                DailyWord existing = existingOpt.get();
                existing.setWord(chosen);
                dailyWordRepository.save(existing);
            }
        } else {
            dailyWordRepository.save(new DailyWord(currentUserService.getCurrentUser(), today, chosen));
        }

        UserWordProgress chosenProgress = userWordProgressRepository
                .findByUser_IdAndWord_Id(userId, chosen.getId())
                .orElse(null);
        return DailyWordResponse.assigned(VocabWordResponse.from(chosen, chosenProgress));
    }

    @Transactional(readOnly = true)
    public DailyWordResponse getRandomWord(List<Integer> chapters, Long excludeWordId) {
        Long userId = currentUserService.getCurrentUserId();
        List<Integer> normalizedChapters = normalizeChapters(chapters);
        List<VocabWord> candidates = findUnlearned(userId, normalizedChapters);

        if (candidates.isEmpty()) {
            return DailyWordResponse.allLearned();
        }

        if (excludeWordId != null && candidates.size() > 1) {
            List<VocabWord> filtered = candidates.stream()
                    .filter(word -> !excludeWordId.equals(word.getId()))
                    .toList();
            if (!filtered.isEmpty()) {
                candidates = filtered;
            }
        }

        VocabWord chosen = candidates.get(random.nextInt(candidates.size()));
        UserWordProgress progress = userWordProgressRepository
                .findByUser_IdAndWord_Id(userId, chosen.getId())
                .orElse(null);
        return DailyWordResponse.assigned(VocabWordResponse.from(chosen, progress));
    }

    private List<Integer> normalizeChapters(List<Integer> chapters) {
        if (chapters == null || chapters.isEmpty()) {
            return List.of();
        }
        return chapters.stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    private List<VocabWord> findUnlearned(Long userId, List<Integer> normalizedChapters) {
        if (normalizedChapters.isEmpty()) {
            return vocabWordRepository.findUnlearnedForUser(userId);
        }
        return vocabWordRepository.findUnlearnedForUserByChapters(userId, normalizedChapters);
    }
}
