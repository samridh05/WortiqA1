package com.netzwerk.vocab.repository;

import com.netzwerk.vocab.entity.Chapter;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ChapterRepository extends JpaRepository<Chapter, Long> {

    List<Chapter> findAllByOrderByChapterNumberAsc();

    Optional<Chapter> findByChapterNumber(Integer chapterNumber);
}
