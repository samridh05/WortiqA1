package com.netzwerk.vocab.service;

import com.netzwerk.vocab.dto.ChapterResponse;
import com.netzwerk.vocab.entity.Chapter;
import com.netzwerk.vocab.repository.ChapterRepository;
import com.netzwerk.vocab.repository.UserWordProgressRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import com.netzwerk.vocab.security.CurrentUserService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class ChapterService {

    private final ChapterRepository chapterRepository;
    private final VocabWordRepository vocabWordRepository;
    private final UserWordProgressRepository userWordProgressRepository;
    private final CurrentUserService currentUserService;

    public ChapterService(
            ChapterRepository chapterRepository,
            VocabWordRepository vocabWordRepository,
            UserWordProgressRepository userWordProgressRepository,
            CurrentUserService currentUserService
    ) {
        this.chapterRepository = chapterRepository;
        this.vocabWordRepository = vocabWordRepository;
        this.userWordProgressRepository = userWordProgressRepository;
        this.currentUserService = currentUserService;
    }

    @Transactional(readOnly = true)
    public List<ChapterResponse> getAllChapters() {
        Long userId = currentUserService.getCurrentUserId();
        List<Chapter> chapters = chapterRepository.findAllByOrderByChapterNumberAsc();

        Map<Long, Long> totalByChapterId = new HashMap<>();
        for (Object[] row : vocabWordRepository.countWordsGroupedByChapter()) {
            Long chapterId = ((Number) row[0]).longValue();
            long totalWords = row[1] != null ? ((Number) row[1]).longValue() : 0L;
            totalByChapterId.put(chapterId, totalWords);
        }

        Map<Long, Long> learnedByChapterId = new HashMap<>();
        for (Object[] row : userWordProgressRepository.countLearnedByUserGroupedByChapter(userId)) {
            Long chapterId = ((Number) row[0]).longValue();
            long learnedWords = row[1] != null ? ((Number) row[1]).longValue() : 0L;
            learnedByChapterId.put(chapterId, learnedWords);
        }

        return chapters.stream()
                .map(chapter -> ChapterResponse.from(
                        chapter,
                        totalByChapterId.getOrDefault(chapter.getId(), 0L),
                        learnedByChapterId.getOrDefault(chapter.getId(), 0L)
                ))
                .toList();
    }
}
