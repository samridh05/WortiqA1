package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.dto.DailyWordResponse;
import com.netzwerk.vocab.service.LearnService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/learn")
public class LearnController {

    private final LearnService learnService;

    public LearnController(LearnService learnService) {
        this.learnService = learnService;
    }

    @GetMapping("/daily")
    public DailyWordResponse getDailyWord(
            @RequestParam(required = false) List<Integer> chapters
    ) {
        return learnService.getDailyWord(chapters);
    }

    @GetMapping("/random")
    public DailyWordResponse getRandomWord(
            @RequestParam(required = false) List<Integer> chapters,
            @RequestParam(required = false) Long excludeWordId
    ) {
        return learnService.getRandomWord(chapters, excludeWordId);
    }
}
