package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.dto.CreateWordRequest;
import com.netzwerk.vocab.dto.ImportChapterSeed;
import com.netzwerk.vocab.dto.ImportResponse;
import com.netzwerk.vocab.dto.VocabWordResponse;
import com.netzwerk.vocab.service.VocabWordService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/words")
@Validated
public class VocabWordController {

    private final VocabWordService vocabWordService;

    public VocabWordController(VocabWordService vocabWordService) {
        this.vocabWordService = vocabWordService;
    }

    @GetMapping
    public List<VocabWordResponse> getWords(
            @RequestParam(required = false) Integer chapterNumber,
            @RequestParam(required = false) List<Integer> chapters,
            @RequestParam(required = false) Boolean learned
    ) {
        return vocabWordService.getWords(chapterNumber, chapters, learned);
    }

    @PostMapping
    public ResponseEntity<VocabWordResponse> createWord(@Valid @RequestBody CreateWordRequest request) {
        VocabWordResponse created = vocabWordService.createWord(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteWord(@PathVariable Long id) {
        vocabWordService.deleteWord(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/import")
    public ImportResponse importChapters(@RequestBody @Valid List<@Valid ImportChapterSeed> seeds) {
        return vocabWordService.importChapters(seeds);
    }

    @PostMapping("/{id}/learn")
    public VocabWordResponse markAsLearned(@PathVariable Long id) {
        return vocabWordService.markAsLearned(id);
    }
}
