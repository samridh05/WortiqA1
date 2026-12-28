package com.netzwerk.vocab.repository;

import com.netzwerk.vocab.entity.DailyWord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

public interface DailyWordRepository extends JpaRepository<DailyWord, Long> {

    Optional<DailyWord> findByUser_IdAndAssignedDate(Long userId, LocalDate assignedDate);

    @Query("SELECT d FROM DailyWord d JOIN FETCH d.word w JOIN FETCH w.chapter " +
            "WHERE d.user.id = :userId AND d.assignedDate = :assignedDate")
    Optional<DailyWord> findByUser_IdAndAssignedDateWithWord(
            @Param("userId") Long userId,
            @Param("assignedDate") LocalDate assignedDate
    );

    @Modifying
    @Query("DELETE FROM DailyWord d WHERE d.word.id = :wordId")
    void deleteByWord_Id(@Param("wordId") Long wordId);
}
