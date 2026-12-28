# Bug List — MovieRecommendationApp (German Vocabulary Backend + React Frontend)

## Bug 1: Performance — `PracticeService.generateQuiz` loads entire word table for every quiz — **FIXED**
**File:** `src/main/java/com/netzwerk/vocab/service/PracticeService.java`, `src/main/java/com/netzwerk/vocab/repository/VocabWordRepository.java`  
Replaced `findAllWithChapter()` with a bounded, chapter-free `findDistractorSample(Pageable)` query sampling a random full page of up to 150 words (`DISTRACTOR_SAMPLE_SIZE = 150`). Updated `PracticeServiceTest` accordingly.

## Bug 2: Logic — `VocabWordService.importChapters` duplicate-check bypass for repeated chapter numbers in one payload — **FALSE POSITIVE (No Change Needed)**
**File:** `src/main/java/com/netzwerk/vocab/service/VocabWordService.java`  
Verified not present: `seenKeys` (`Set<WordKey>`) is scoped across the entire `importChapters` call (line 96, checked at lines 145–149), so repeated words in a second `ImportChapterSeed` for the same chapter are skipped before the DB check runs. Pre-existing chapters always have `chapterExistedInDb == true`, and `uk_vocab_chapter_word` enforces uniqueness in the DB as a final backstop.

## Bug 3: Frontend resource waste — `WordBankPage.fetchWords` uses flag-based cancellation instead of `AbortController` — **FIXED**
**File:** `frontend/src/pages/WordBankPage.tsx`, `frontend/src/api/client.ts`  
Added optional `signal?: AbortSignal` support to `getWords` (propagating `AbortError` cleanly without wrapping it as a network error) and switched `WordBankPage` from `{ cancelled: boolean }` to `AbortController`, aborting in-flight requests on unmount or filter change.

## Bug 4: Frontend UX — `PracticePage` "Retry" button not disabled during loading — **FIXED**
**File:** `frontend/src/pages/PracticePage.tsx`  
Added `disabled={isLoading}` and disabled styling to the error-banner `Retry` button.

## Bug 5: Cosmetic — Backend/frontend precision mismatch on accuracy percent — **FIXED**
**File:** `frontend/src/pages/StatsPage.tsx`  
Updated display from `stats.accuracyPercent.toFixed(1)%` to `stats.accuracyPercent.toFixed(2)%` to match `StatsService` rounding.

## Bug 6: Configuration — `CorsConfig` hardcoded localhost origins — **FIXED**
**File:** `src/main/java/com/netzwerk/vocab/config/CorsConfig.java`, `src/main/resources/application.properties`  
Externalized allowed origins via `@Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:3000}")`, configurable in `application.properties` through the `CORS_ALLOWED_ORIGINS` environment variable while preserving the same localhost defaults for dev.

---

## Verified Correct (No Bugs Found)
- `VocabWordService.createWord` — TOCTOU between `exists` check and `save`, but DB unique constraint `uk_vocab_chapter_word` catches duplicates at persistence layer.
- `LearnService.getDailyWord` — chapter filter logic correct; learned words persist across filters by design.
- `PracticeService.submitAnswer` — properly validates learned status and article eligibility before recording attempts.
- `PracticeService.buildOptions` — correctly deduplicates distractors case-insensitively, prefers same-POS candidates.
- `DataSeeder` — idempotent; skips if data already exists.
- All controllers — proper exception handling via `GlobalExceptionHandler`.
- All 32 unit tests pass; backend and frontend both build cleanly.
