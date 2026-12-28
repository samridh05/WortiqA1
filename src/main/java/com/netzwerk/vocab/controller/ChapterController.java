package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.dto.ChapterResponse;
import com.netzwerk.vocab.service.ChapterService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/chapters")
public class ChapterController {

    private final ChapterService chapterService;

    public ChapterController(ChapterService chapterService) {
        this.chapterService = chapterService;
    }

    @GetMapping
    public List<ChapterResponse> getAllChapters() {
        return chapterService.getAllChapters();
    }
}
