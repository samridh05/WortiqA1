package com.netzwerk.vocab.repository;

import com.netzwerk.vocab.entity.PracticeAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PracticeAttemptRepository extends JpaRepository<PracticeAttempt, Long> {

    long countByUser_Id(Long userId);

    long countByUser_IdAndIsCorrectTrue(Long userId);

    @Query("SELECT a.user.id, COUNT(a), " +
            "COALESCE(SUM(CASE WHEN a.isCorrect = true THEN 1L ELSE 0L END), 0L) " +
            "FROM PracticeAttempt a " +
            "GROUP BY a.user.id")
    List<Object[]> countAttemptsGroupedByUser();

    @Modifying
    @Query("DELETE FROM PracticeAttempt a WHERE a.word.id = :wordId")
    void deleteByWord_Id(@Param("wordId") Long wordId);
}
