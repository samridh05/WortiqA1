package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.dto.AiExampleResponse;
import com.netzwerk.vocab.dto.AiExplainRequest;
import com.netzwerk.vocab.dto.AiExplainResponse;
import com.netzwerk.vocab.service.AiService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final AiService aiService;

    public AiController(AiService aiService) {
        this.aiService = aiService;
    }

    @PostMapping("/explain")
    public ResponseEntity<AiExplainResponse> explainWrongAnswer(@Valid @RequestBody AiExplainRequest request) {
        return ResponseEntity.ok(aiService.explainWrongAnswer(request));
    }

    @PostMapping("/words/{wordId}/example")
    public ResponseEntity<AiExampleResponse> generateExample(@PathVariable Long wordId) {
        return ResponseEntity.ok(aiService.generateExample(wordId));
    }
}
