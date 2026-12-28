package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.StatsResponse;
import com.netzwerk.vocab.dto.StudyGroupMemberStatsResponse;
import com.netzwerk.vocab.entity.AppUser;
import com.netzwerk.vocab.repository.PracticeAttemptRepository;
import com.netzwerk.vocab.repository.UserRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.lang.reflect.RecordComponent;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StatsServiceTest {

    private static final Instant FIXED_INSTANT = Instant.parse("2026-12-27T11:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_INSTANT, ZoneOffset.UTC);
    private static final LocalDate TODAY = LocalDate.now(FIXED_CLOCK);
    private static final LocalDateTime NOW = LocalDateTime.now(FIXED_CLOCK);

    @Mock
    private VocabWordRepository vocabWordRepository;

    @Mock
    private UserWordProgressRepository userWordProgressRepository;

    @Mock
    private PracticeAttemptRepository practiceAttemptRepository;

    @Mock
    private UserRepository userRepository;

    private CurrentUserService currentUserService;

    private StatsService statsService;

    @BeforeEach
    void setUp() {
        currentUserService = new CurrentUserService(null) {
            @Override
            public Long getCurrentUserId() {
                return 10L;
            }
        };
        statsService = new StatsService(
                vocabWordRepository,
                userWordProgressRepository,
                practiceAttemptRepository,
                userRepository,
                currentUserService,
                FIXED_CLOCK
        );
    }

    @Test
    void getStatsIncludesDueTodayAndRoundsAccuracyToTwoDecimals() {
        when(vocabWordRepository.count()).thenReturn(1956L);
        when(userWordProgressRepository.countByUser_IdAndIsLearnedTrue(10L)).thenReturn(25L);
        when(userWordProgressRepository.countByUser_IdAndIsLearnedTrueAndLearnedDate(10L, TODAY)).thenReturn(4L);
        when(userWordProgressRepository.countByUser_IdAndIsLearnedTrueAndLearnedDate(10L, TODAY.minusDays(1)))
                .thenReturn(6L);
        when(userWordProgressRepository.countDue(10L, TODAY)).thenReturn(9L);
        when(practiceAttemptRepository.countByUser_Id(10L)).thenReturn(3L);
        when(practiceAttemptRepository.countByUser_IdAndIsCorrectTrue(10L)).thenReturn(2L);

        StatsResponse stats = statsService.getStats();

        assertThat(stats.totalWords()).isEqualTo(1956L);
        assertThat(stats.totalLearned()).isEqualTo(25L);
        assertThat(stats.learnedToday()).isEqualTo(4L);
        assertThat(stats.learnedYesterdayCount()).isEqualTo(6L);
        assertThat(stats.dueToday()).isEqualTo(9L);
        assertThat(stats.totalAttempts()).isEqualTo(3L);
        assertThat(stats.correctAttempts()).isEqualTo(2L);
        assertThat(stats.accuracyPercent()).isEqualTo(66.67);
    }

    @Test
    void getStatsReturnsZeroAccuracyWhenNoAttemptsExist() {
        when(vocabWordRepository.count()).thenReturn(1956L);
        when(userWordProgressRepository.countByUser_IdAndIsLearnedTrue(10L)).thenReturn(0L);
        when(userWordProgressRepository.countByUser_IdAndIsLearnedTrueAndLearnedDate(10L, TODAY)).thenReturn(0L);
        when(userWordProgressRepository.countByUser_IdAndIsLearnedTrueAndLearnedDate(10L, TODAY.minusDays(1)))
                .thenReturn(0L);
        when(userWordProgressRepository.countDue(10L, TODAY)).thenReturn(0L);
        when(practiceAttemptRepository.countByUser_Id(10L)).thenReturn(0L);
        when(practiceAttemptRepository.countByUser_IdAndIsCorrectTrue(10L)).thenReturn(0L);

        assertThat(statsService.getStats().accuracyPercent()).isZero();
    }

    @Test
    void getGroupStatsSortsByTotalLearnedDescThenDisplayNameAscAndDefaultsMissingRows() {
        AppUser zoe = user(1L, "zoe@example.com", "Zoe");
        AppUser anna = user(2L, "anna@example.com", "anna");
        AppUser bob = user(3L, "bob@example.com", "Bob");
        AppUser newUser = user(4L, "new@example.com", "Clara");

        when(userRepository.findAllByOrderByIdAsc()).thenReturn(List.of(zoe, anna, bob, newUser));
        when(userWordProgressRepository.countGroupProgressStats(TODAY)).thenReturn(List.of(
                new Object[]{1L, 10L, 2L, 3L},
                new Object[]{2L, 15L, 5L, 1L},
                new Object[]{3L, 15L, 1L, 4L}
        ));
        when(practiceAttemptRepository.countAttemptsGroupedByUser()).thenReturn(List.of(
                new Object[]{1L, 6L, 5L},
                new Object[]{2L, 7L, 5L}
        ));

        List<StudyGroupMemberStatsResponse> group = statsService.getGroupStats();

        assertThat(group)
                .extracting(StudyGroupMemberStatsResponse::displayName)
                .containsExactly("anna", "Bob", "Zoe", "Clara");

        assertThat(group.get(0).totalLearned()).isEqualTo(15L);
        assertThat(group.get(0).dueToday()).isEqualTo(1L);
        assertThat(group.get(0).accuracyPercent()).isEqualTo(71.43);

        assertThat(group.get(1).totalLearned()).isEqualTo(15L);
        assertThat(group.get(1).accuracyPercent()).isZero();

        assertThat(group.get(2).totalLearned()).isEqualTo(10L);
        assertThat(group.get(2).accuracyPercent()).isEqualTo(83.33);

        assertThat(group.get(3).totalLearned()).isZero();
        assertThat(group.get(3).learnedToday()).isZero();
        assertThat(group.get(3).dueToday()).isZero();
        assertThat(group.get(3).totalAttempts()).isZero();
        assertThat(group.get(3).correctAttempts()).isZero();
        assertThat(group.get(3).accuracyPercent()).isZero();
    }

    @Test
    void studyGroupMemberStatsResponseContainsNoEmailOrPasswordFields() {
        List<String> componentNames = Arrays.stream(StudyGroupMemberStatsResponse.class.getRecordComponents())
                .map(RecordComponent::getName)
                .toList();

        assertThat(componentNames)
                .doesNotContain("email", "password", "passwordHash");
    }

    private AppUser user(Long id, String email, String displayName) {
        AppUser u = new AppUser(email, displayName, "hash", NOW);
        u.setId(id);
        return u;
    }
}
