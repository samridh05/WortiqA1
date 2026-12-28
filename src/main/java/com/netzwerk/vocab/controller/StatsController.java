package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.dto.StatsResponse;
import com.netzwerk.vocab.dto.StudyGroupMemberStatsResponse;
import com.netzwerk.vocab.service.StatsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/stats")
public class StatsController {

    private final StatsService statsService;

    public StatsController(StatsService statsService) {
        this.statsService = statsService;
    }

    @GetMapping
    public StatsResponse getStats() {
        return statsService.getStats();
    }

    @GetMapping("/group")
    public List<StudyGroupMemberStatsResponse> getGroupStats() {
        return statsService.getGroupStats();
    }
}
