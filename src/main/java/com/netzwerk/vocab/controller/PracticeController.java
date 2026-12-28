package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.dto.PracticeSubmitRequest;
import com.netzwerk.vocab.dto.PracticeSubmitResponse;
import com.netzwerk.vocab.dto.QuizResponse;
import com.netzwerk.vocab.service.PracticeService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/practice")
public class PracticeController {

    private final PracticeService practiceService;

    public PracticeController(PracticeService practiceService) {
        this.practiceService = practiceService;
    }

    @GetMapping("/quiz")
    public QuizResponse getQuiz(
            @RequestParam(defaultValue = "ALL") String scope,
            @RequestParam(required = false) List<Integer> chapters,
            @RequestParam(defaultValue = "MIXED") String type,
            @RequestParam(defaultValue = "10") int limit
    ) {
        return practiceService.generateQuiz(scope, chapters, type, limit);
    }

    @PostMapping("/submit")
    public PracticeSubmitResponse submitAnswer(@Valid @RequestBody PracticeSubmitRequest request) {
        return practiceService.submitAnswer(request);
    }
}
