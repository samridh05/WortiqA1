package com.netzwerk.vocab.dto;

public record DailyWordResponse(
        String status,
        String message,
        VocabWordResponse word
) {

    public static DailyWordResponse assigned(VocabWordResponse word) {
        return new DailyWordResponse("ASSIGNED", null, word);
    }

    public static DailyWordResponse allLearned() {
        return new DailyWordResponse(
                "ALL_LEARNED",
                "All words in the selected chapters are already learned.",
                null
        );
    }
}
