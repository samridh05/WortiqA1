package com.netzwerk.vocab.controller;

import com.netzwerk.vocab.exception.BadRequestException;
import com.netzwerk.vocab.security.CurrentUserService;
import com.netzwerk.vocab.service.ExportService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

@RestController
@RequestMapping("/api/stats")
public class ExportController {

    private static final MediaType TEXT_CSV_UTF8 = new MediaType("text", "csv", StandardCharsets.UTF_8);

    private final ExportService exportService;
    private final CurrentUserService currentUserService;
    private final Clock clock;

    public ExportController(
            ExportService exportService,
            CurrentUserService currentUserService,
            Clock clock
    ) {
        this.exportService = exportService;
        this.currentUserService = currentUserService;
        this.clock = clock;
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportProgress(
            @RequestParam(name = "format", defaultValue = "json") String format
    ) {
        String normalizedFormat = format == null ? "" : format.trim().toLowerCase(Locale.ROOT);
        Long userId = currentUserService.getCurrentUserId();
        String dateStamp = LocalDate.now(clock).format(DateTimeFormatter.ISO_LOCAL_DATE);

        byte[] payload;
        MediaType contentType;
        String extension;

        switch (normalizedFormat) {
            case "json" -> {
                payload = exportService.exportJson(userId);
                contentType = MediaType.APPLICATION_JSON;
                extension = "json";
            }
            case "csv" -> {
                payload = exportService.exportCsv(userId);
                contentType = TEXT_CSV_UTF8;
                extension = "csv";
            }
            default -> throw new BadRequestException(
                    "Unsupported export format '" + format + "'. Supported formats: json, csv"
            );
        }

        String filename = "wortiq-a1-progress-" + dateStamp + "." + extension;

        return ResponseEntity.ok()
                .contentType(contentType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .body(payload);
    }
}
