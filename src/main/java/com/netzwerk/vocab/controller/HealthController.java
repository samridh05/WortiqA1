package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.repository.ChapterRepository;
import com.netzwerk.vocab.repository.VocabWordRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final ChapterRepository chapterRepository;
    private final VocabWordRepository vocabWordRepository;

    public HealthController(
            ChapterRepository chapterRepository,
            VocabWordRepository vocabWordRepository
    ) {
        this.chapterRepository = chapterRepository;
        this.vocabWordRepository = vocabWordRepository;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> health() {
        long chapters = chapterRepository.count();
        long words = vocabWordRepository.count();
        return ResponseEntity.ok(Map.of(
                "status", "ok",
                "chapters", chapters,
                "words", words
        ));
    }
}
