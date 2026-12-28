package com.netzwerk.vocab.repository;

import com.netzwerk.vocab.entity.UserWordProgress;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserWordProgressRepository extends JpaRepository<UserWordProgress, Long> {

    Optional<UserWordProgress> findByUser_IdAndWord_Id(Long userId, Long wordId);

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter " +
            "WHERE p.user.id = :userId AND w.id = :wordId")
    Optional<UserWordProgress> findByUser_IdAndWord_IdWithWordAndChapter(
            @Param("userId") Long userId,
            @Param("wordId") Long wordId
    );

    List<UserWordProgress> findByUser_IdAndWord_IdIn(Long userId, Collection<Long> wordIds);

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findLearnedAll(@Param("userId") Long userId);

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true AND c.chapterNumber IN :chapters " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findLearnedByChapters(
            @Param("userId") Long userId,
            @Param("chapters") List<Integer> chapters
    );

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true AND p.learnedDate = :date " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findLearnedByDate(
            @Param("userId") Long userId,
            @Param("date") LocalDate date
    );

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true AND p.learnedDate = :date " +
            "AND c.chapterNumber IN :chapters " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findLearnedByDateAndChapters(
            @Param("userId") Long userId,
            @Param("date") LocalDate date,
            @Param("chapters") List<Integer> chapters
    );

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true " +
            "AND (p.nextReviewDate IS NULL OR p.nextReviewDate <= :today) " +
            "ORDER BY p.nextReviewDate ASC, c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findDue(
            @Param("userId") Long userId,
            @Param("today") LocalDate today
    );

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true " +
            "AND (p.nextReviewDate IS NULL OR p.nextReviewDate <= :today) " +
            "AND c.chapterNumber IN :chapters " +
            "ORDER BY p.nextReviewDate ASC, c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findDueByChapters(
            @Param("userId") Long userId,
            @Param("today") LocalDate today,
            @Param("chapters") List<Integer> chapters
    );

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true AND p.incorrectCount > 0 " +
            "AND (p.correctCount * 10) < ((p.correctCount + p.incorrectCount) * 7) " +
            "ORDER BY CAST(p.correctCount AS double) / (p.correctCount + p.incorrectCount) ASC, " +
            "p.incorrectCount DESC, c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findWeak(@Param("userId") Long userId);

    @Query("SELECT p FROM UserWordProgress p JOIN FETCH p.word w JOIN FETCH w.chapter c " +
            "WHERE p.user.id = :userId AND p.isLearned = true AND p.incorrectCount > 0 " +
            "AND (p.correctCount * 10) < ((p.correctCount + p.incorrectCount) * 7) " +
            "AND c.chapterNumber IN :chapters " +
            "ORDER BY CAST(p.correctCount AS double) / (p.correctCount + p.incorrectCount) ASC, " +
            "p.incorrectCount DESC, c.chapterNumber ASC, w.id ASC")
    List<UserWordProgress> findWeakByChapters(
            @Param("userId") Long userId,
            @Param("chapters") List<Integer> chapters
    );

    long countByUser_IdAndIsLearnedTrue(Long userId);

    long countByUser_IdAndIsLearnedTrueAndLearnedDate(Long userId, LocalDate learnedDate);

    @Query("SELECT COUNT(p) FROM UserWordProgress p " +
            "WHERE p.user.id = :userId AND p.isLearned = true " +
            "AND (p.nextReviewDate IS NULL OR p.nextReviewDate <= :today)")
    long countDue(@Param("userId") Long userId, @Param("today") LocalDate today);

    @Query("SELECT p.word.chapter.id, COUNT(p) FROM UserWordProgress p " +
            "WHERE p.user.id = :userId AND p.isLearned = true " +
            "GROUP BY p.word.chapter.id")
    List<Object[]> countLearnedByUserGroupedByChapter(@Param("userId") Long userId);

    @Query("SELECT u.id, " +
            "COALESCE(SUM(CASE WHEN p.isLearned = true THEN 1L ELSE 0L END), 0L), " +
            "COALESCE(SUM(CASE WHEN p.isLearned = true AND p.learnedDate = :today THEN 1L ELSE 0L END), 0L), " +
            "COALESCE(SUM(CASE WHEN p.isLearned = true AND (p.nextReviewDate IS NULL OR p.nextReviewDate <= :today) THEN 1L ELSE 0L END), 0L) " +
            "FROM AppUser u " +
            "LEFT JOIN UserWordProgress p ON p.user.id = u.id " +
            "GROUP BY u.id")
    List<Object[]> countGroupProgressStats(@Param("today") LocalDate today);

    @Modifying
    @Query("DELETE FROM UserWordProgress p WHERE p.word.id = :wordId")
    void deleteByWord_Id(@Param("wordId") Long wordId);
}
