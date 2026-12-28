package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.StatsResponse;
import com.netzwerk.vocab.dto.StudyGroupMemberStatsResponse;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.repository.PracticeAttemptRepository;
import com.netzwerk.vocab.repository.UserRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class StatsService {

    private final VocabWordRepository vocabWordRepository;
    private final UserWordProgressRepository userWordProgressRepository;
    private final PracticeAttemptRepository practiceAttemptRepository;
    private final UserRepository userRepository;
    private final CurrentUserService currentUserService;
    private final Clock clock;

    public StatsService(
            VocabWordRepository vocabWordRepository,
            UserWordProgressRepository userWordProgressRepository,
            PracticeAttemptRepository practiceAttemptRepository,
            UserRepository userRepository,
            CurrentUserService currentUserService,
            Clock clock
    ) {
        this.vocabWordRepository = vocabWordRepository;
        this.userWordProgressRepository = userWordProgressRepository;
        this.practiceAttemptRepository = practiceAttemptRepository;
        this.userRepository = userRepository;
        this.currentUserService = currentUserService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public StatsResponse getStats() {
        Long userId = currentUserService.getCurrentUserId();
        LocalDate today = LocalDate.now(clock);

        long totalWords = vocabWordRepository.count();
        long totalLearned = userWordProgressRepository.countByUser_IdAndIsLearnedTrue(userId);
        long learnedToday = userWordProgressRepository.countByUser_IdAndIsLearnedTrueAndLearnedDate(userId, today);
        long learnedYesterdayCount =
                userWordProgressRepository.countByUser_IdAndIsLearnedTrueAndLearnedDate(userId, today.minusDays(1));
        long dueToday = userWordProgressRepository.countDue(userId, today);
        long totalAttempts = practiceAttemptRepository.countByUser_Id(userId);
        long correctAttempts = practiceAttemptRepository.countByUser_IdAndIsCorrectTrue(userId);
        double accuracyPercent = computeAccuracyPercent(correctAttempts, totalAttempts);

        return new StatsResponse(
                totalWords,
                totalLearned,
                learnedToday,
                learnedYesterdayCount,
                dueToday,
                totalAttempts,
                correctAttempts,
                accuracyPercent
        );
    }

    @Transactional(readOnly = true)
    public List<StudyGroupMemberStatsResponse> getGroupStats() {
        LocalDate today = LocalDate.now(clock);
        List<AppUser> users = userRepository.findAllByOrderByIdAsc();

        Map<Long, long[]> progressByUserId = new HashMap<>();
        for (Object[] row : userWordProgressRepository.countGroupProgressStats(today)) {
            Long userId = ((Number) row[0]).longValue();
            long totalLearned = toLong(row[1]);
            long learnedToday = toLong(row[2]);
            long dueToday = toLong(row[3]);
            progressByUserId.put(userId, new long[]{totalLearned, learnedToday, dueToday});
        }

        Map<Long, long[]> attemptsByUserId = new HashMap<>();
        for (Object[] row : practiceAttemptRepository.countAttemptsGroupedByUser()) {
            Long userId = ((Number) row[0]).longValue();
            long totalAttempts = toLong(row[1]);
            long correctAttempts = toLong(row[2]);
            attemptsByUserId.put(userId, new long[]{totalAttempts, correctAttempts});
        }

        return users.stream()
                .map(user -> {
                    long[] progress = progressByUserId.getOrDefault(user.getId(), new long[]{0L, 0L, 0L});
                    long[] attempts = attemptsByUserId.getOrDefault(user.getId(), new long[]{0L, 0L});
                    double accuracyPercent = computeAccuracyPercent(attempts[1], attempts[0]);
                    return new StudyGroupMemberStatsResponse(
                            user.getId(),
                            user.getDisplayName(),
                            progress[0],
                            progress[1],
                            progress[2],
                            attempts[0],
                            attempts[1],
                            accuracyPercent
                    );
                })
                .sorted(Comparator.comparingLong(StudyGroupMemberStatsResponse::totalLearned).reversed()
                        .thenComparing(StudyGroupMemberStatsResponse::displayName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private static long toLong(Object value) {
        return value != null ? ((Number) value).longValue() : 0L;
    }

    private static double computeAccuracyPercent(long correctAttempts, long totalAttempts) {
        return totalAttempts == 0
                ? 0.0
                : Math.round((correctAttempts * 100.0 / totalAttempts) * 100.0) / 100.0;
    }
}
