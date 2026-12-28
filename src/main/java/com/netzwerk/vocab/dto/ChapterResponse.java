package com.netzwerk.vocab.dto;

import com.netzwerk.vocab.entity.Chapter;

public record ChapterResponse(
        Long id,
        Integer chapterNumber,
        String sublevel,
        String title,
        String topicSummary,
        long totalWords,
        long learnedWords
) {

    public static ChapterResponse from(Chapter chapter, long totalWords, long learnedWords) {
        return new ChapterResponse(
                chapter.getId(),
                chapter.getChapterNumber(),
                chapter.getSublevel(),
                chapter.getTitle(),
                chapter.getTopicSummary(),
                totalWords,
                learnedWords
        );
    }
}
