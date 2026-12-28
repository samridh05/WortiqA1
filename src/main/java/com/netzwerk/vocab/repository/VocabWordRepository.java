package com.netzwerk.vocab.repository;

import com.netzwerk.vocab.entity.VocabWord;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface VocabWordRepository extends JpaRepository<VocabWord, Long> {

    @Query("SELECT w FROM VocabWord w JOIN FETCH w.chapter WHERE w.id = :id")
    Optional<VocabWord> findByIdWithChapter(@Param("id") Long id);

    @Query("SELECT w FROM VocabWord w JOIN FETCH w.chapter c ORDER BY c.chapterNumber ASC, w.id ASC")
    List<VocabWord> findAllWithChapter();

    @Query("SELECT w FROM VocabWord w ORDER BY w.id ASC")
    List<VocabWord> findDistractorSample(Pageable pageable);

    boolean existsByChapter_ChapterNumberAndGermanWordIgnoreCase(Integer chapterNumber, String germanWord);

    boolean existsByChapter_ChapterNumberAndGermanWordIgnoreCaseAndIdNot(
            Integer chapterNumber,
            String germanWord,
            Long id
    );

    @Query("SELECT w FROM VocabWord w JOIN FETCH w.chapter c " +
            "WHERE (:chapterNumber IS NULL OR c.chapterNumber = :chapterNumber) " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<VocabWord> findByChapterFilter(@Param("chapterNumber") Integer chapterNumber);

    @Query("SELECT w FROM VocabWord w JOIN FETCH w.chapter c " +
            "WHERE c.chapterNumber IN :chapters " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<VocabWord> findByChapters(@Param("chapters") List<Integer> chapters);

    @Query("SELECT w FROM VocabWord w JOIN FETCH w.chapter c " +
            "WHERE NOT EXISTS (" +
            "  SELECT 1 FROM UserWordProgress p " +
            "  WHERE p.user.id = :userId AND p.word.id = w.id AND p.isLearned = true" +
            ") " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<VocabWord> findUnlearnedForUser(@Param("userId") Long userId);

    @Query("SELECT w FROM VocabWord w JOIN FETCH w.chapter c " +
            "WHERE c.chapterNumber IN :chapters " +
            "AND NOT EXISTS (" +
            "  SELECT 1 FROM UserWordProgress p " +
            "  WHERE p.user.id = :userId AND p.word.id = w.id AND p.isLearned = true" +
            ") " +
            "ORDER BY c.chapterNumber ASC, w.id ASC")
    List<VocabWord> findUnlearnedForUserByChapters(
            @Param("userId") Long userId,
            @Param("chapters") List<Integer> chapters
    );

    @Query("SELECT w.chapter.id, COUNT(w) FROM VocabWord w GROUP BY w.chapter.id")
    List<Object[]> countWordsGroupedByChapter();
}
