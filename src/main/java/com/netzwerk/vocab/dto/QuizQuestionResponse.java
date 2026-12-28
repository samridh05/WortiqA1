package com.netzwerk.vocab.dto;

import com.netzwerk.vocab.entity.PartOfSpeech;
import com.netzwerk.vocab.entity.QuestionType;

import java.util.List;

public record QuizQuestionResponse(
        Long wordId,
        Integer chapterNumber,
        QuestionType questionType,
        String prompt,
        List<String> options,
        PartOfSpeech partOfSpeech
) {
}
