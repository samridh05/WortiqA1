import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  ApiError,
  getDailyWord,
  getRandomWord,
  markWordLearned,
} from '../api/client';
import { AiExampleButton } from '../components/AiExampleButton';
import { ChapterFilterStrip } from '../components/ChapterFilterStrip';
import { GenderBadge } from '../components/GenderBadge';
import { SpeakButton } from '../components/SpeakButton';
import type { DailyWordResponse, VocabWordResponse } from '../types/api';
import { getLearnedReviewStatus } from '../utils/reviewStatus';

export type LearnWordSource = 'daily' | 'random';

export interface LearnSessionState {
  hasStarted: boolean;
  word: VocabWordResponse | null;
  wordSource: LearnWordSource;
  isAllLearned: boolean;
  loadedChaptersKey: string | null;
}

export interface LearnPageProps {
  session: LearnSessionState;
  onSessionChange: Dispatch<SetStateAction<LearnSessionState>>;
  selectedChapters: number[];
  onChaptersChange: (chapters: number[]) => void;
  onGoToPractice: () => void;
  onWordChanged?: () => void;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return 'Server is waking up or temporarily unreachable. Please wait a few seconds and try again.';
    }
    return err.message || 'Something went wrong while loading vocabulary.';
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return 'An unexpected error occurred. Please try again.';
}

function formatChapterScopeSummary(chapters: number[]): string {
  if (chapters.length === 0) {
    return 'All 12 chapters from Netzwerk neu A1';
  }
  if (chapters.length === 1) {
    return `Chapter ${String(chapters[0]).padStart(2, '0')} from Netzwerk neu A1`;
  }
  return `Chapters ${chapters.map((n) => String(n).padStart(2, '0')).join(', ')} from Netzwerk neu A1`;
}

function LearnCardSkeleton() {
  return (
    <section
      aria-label="Loading vocabulary card"
      aria-busy="true"
      className="w-full max-w-[760px] hero-glass p-8 md:p-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
        <div className="flex items-center gap-2.5">
          <div className="h-6 w-28 rounded-full bg-[#2a2a2a]" />
          <div className="h-6 w-40 rounded-full bg-[#1b1b1b] border border-[#5c3f45]/25" />
        </div>
        <div className="h-6 w-16 rounded-full bg-[#1b1b1b] border border-[#5c3f45]/25" />
      </div>

      <div className="mb-7 space-y-4">
        <div className="flex flex-wrap items-center gap-3.5">
          <div className="h-8 w-14 rounded-full bg-[#2a2a2a]" />
          <div className="h-11 md:h-12 w-56 md:w-72 rounded-xl bg-[#2a2a2a]" />
          <div className="h-6 w-12 rounded-full bg-[#1b1b1b]" />
        </div>
        <div className="h-7 w-48 rounded-lg bg-[#2a2a2a]/80" />
      </div>

      <div className="inset-example p-5 mb-7 space-y-2.5">
        <div className="h-5 w-4/5 rounded-md bg-[#2a2a2a]/70" />
        <div className="h-4 w-3/5 rounded-md bg-[#2a2a2a]/50" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="h-6 w-24 rounded-full bg-[#1b1b1b]" />
        <div className="h-6 w-36 rounded-full bg-[#1b1b1b]" />
      </div>
    </section>
  );
}

export function LearnPage({
  session,
  onSessionChange,
  selectedChapters,
  onChaptersChange,
  onGoToPractice,
  onWordChanged,
}: LearnPageProps): JSX.Element {
  const { hasStarted, word, wordSource, isAllLearned, loadedChaptersKey } = session;

  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingRandom, setIsFetchingRandom] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const chaptersKey = useMemo(
    () =>
      Array.from(new Set(selectedChapters))
        .sort((a, b) => a - b)
        .join(','),
    [selectedChapters]
  );

  const normalizedChapters = useMemo(
    () => (chaptersKey ? chaptersKey.split(',').map((n) => Number(n)) : []),
    [chaptersKey]
  );

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      requestIdRef.current += 1;
    };
  }, []);

  const applyWordPayload = useCallback(
    (data: DailyWordResponse, source: LearnWordSource, targetChaptersKey: string) => {
      if (data.status === 'ALL_LEARNED' || !data.word) {
        onSessionChange({
          hasStarted: true,
          word: null,
          wordSource: source,
          isAllLearned: true,
          loadedChaptersKey: targetChaptersKey,
        });
        return;
      }

      onSessionChange({
        hasStarted: true,
        word: data.word,
        wordSource: source,
        isAllLearned: false,
        loadedChaptersKey: targetChaptersKey,
      });
    },
    [onSessionChange]
  );

  const fetchDaily = useCallback(
    async (chapters: number[], targetChaptersKey: string) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqId = ++requestIdRef.current;
      setIsLoading(true);
      setIsFetchingRandom(false);
      setIsMutating(false);
      setLoadError(null);
      setActionError(null);

      const startedAt = Date.now();
      try {
        const data = await getDailyWord(chapters, controller.signal);
        const elapsed = Date.now() - startedAt;
        if (elapsed < 180) {
          await new Promise<void>((resolve) => {
            const t = window.setTimeout(resolve, 180 - elapsed);
            controller.signal.addEventListener(
              'abort',
              () => {
                window.clearTimeout(t);
                resolve();
              },
              { once: true }
            );
          });
        }
        if (controller.signal.aborted || requestIdRef.current !== reqId) return;
        applyWordPayload(data, 'daily', targetChaptersKey);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (requestIdRef.current !== reqId) return;
        onSessionChange((prev) => ({
          ...prev,
          hasStarted: true,
          word: null,
          isAllLearned: false,
        }));
        setLoadError(extractErrorMessage(err));
      } finally {
        if (requestIdRef.current === reqId) {
          setIsLoading(false);
        }
      }
    },
    [applyWordPayload, onSessionChange]
  );

  // Only auto-fetch when the session is already started and either no word is loaded
  // for this scope yet (e.g., deep link from Chapters) or chapter filter changed.
  useEffect(() => {
    if (!hasStarted || loadError) return;
    if (loadedChaptersKey === chaptersKey && (word !== null || isAllLearned)) {
      return;
    }
    void fetchDaily(normalizedChapters, chaptersKey);
  }, [
    hasStarted,
    loadError,
    loadedChaptersKey,
    chaptersKey,
    word,
    isAllLearned,
    normalizedChapters,
    fetchDaily,
  ]);

  const handleStartLearning = () => {
    onSessionChange((prev) => ({ ...prev, hasStarted: true }));
  };

  const handleMarkLearned = async () => {
    if (!word || word.isLearned || isMutating || isLoading || isFetchingRandom) return;

    const targetWord = word;
    const reqId = requestIdRef.current;
    setIsMutating(true);
    setActionError(null);

    try {
      const updated = await markWordLearned(targetWord.id);
      if (requestIdRef.current !== reqId) return;
      onSessionChange((prev) => ({
        ...prev,
        word: updated,
      }));
      onWordChanged?.();
    } catch (err) {
      if (requestIdRef.current !== reqId) return;
      setActionError(extractErrorMessage(err));
    } finally {
      if (requestIdRef.current === reqId) {
        setIsMutating(false);
      }
    }
  };

  const handleNextRandom = async () => {
    if (isFetchingRandom || isMutating || isLoading) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const reqId = ++requestIdRef.current;
    const excludeId = word?.id;
    setIsFetchingRandom(true);
    setActionError(null);

    try {
      const data = await getRandomWord(normalizedChapters, excludeId, controller.signal);
      if (requestIdRef.current !== reqId) return;
      applyWordPayload(data, 'random', chaptersKey);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (requestIdRef.current !== reqId) return;
      setActionError(extractErrorMessage(err));
    } finally {
      if (requestIdRef.current === reqId) {
        setIsFetchingRandom(false);
      }
    }
  };

  const isBusy = isLoading || isFetchingRandom || isMutating;
  const hasPlural = Boolean(word?.pluralForm && word.pluralForm.trim().length > 0);
  const hasVerbForms = Boolean(word?.verbForms && word.verbForms.trim().length > 0);
  const hasExampleDe = Boolean(word?.exampleDe && word.exampleDe.trim().length > 0);
  const hasExampleEn = Boolean(word?.exampleEn && word.exampleEn.trim().length > 0);
  const hasExample = hasExampleDe || hasExampleEn;
  const reviewStatus = word ? getLearnedReviewStatus(word) : null;

  return (
    <div className="w-full flex flex-col items-center pt-4 md:pt-8 pb-6">
      <section aria-label="Chapter Filter" className="w-full max-w-[760px] mb-8">
        <ChapterFilterStrip
          selectedChapters={selectedChapters}
          onChange={onChaptersChange}
        />
      </section>

      {!hasStarted ? (
        <section
          aria-label="Start Learning"
          className="w-full max-w-[760px] rounded-2xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-8 md:p-12 text-center flex flex-col items-center"
        >
          <span className="text-xs font-medium text-[#00dbe9] tracking-wide">
            Daily Vocabulary Session
          </span>
          <h1 className="mt-3 font-sans text-2xl md:text-3xl font-semibold tracking-tight text-[#e2e2e2]">
            Ready to learn today&apos;s German words?
          </h1>
          <p className="mt-2.5 text-sm md:text-base text-[#d6c2c5] max-w-md">
            Selected scope: {formatChapterScopeSummary(normalizedChapters)}. Click
            below when you&apos;re ready to reveal your word of the day.
          </p>
          <button
            type="button"
            onClick={handleStartLearning}
            className="mt-7 cta-primary px-7 py-3 rounded-full text-sm font-semibold inline-flex items-center gap-2"
          >
            <span>Start Learning</span>
          </button>
        </section>
      ) : isLoading ? (
        <LearnCardSkeleton />
      ) : loadError ? (
        <section
          role="alert"
          className="error-container w-full max-w-[760px] rounded-[32px] p-8 md:p-10 text-center bg-[#1f1f1f]/75 border border-[#93000a]/80"
        >
          <div className="w-14 h-14 mx-auto mb-5 rounded-full bg-[#93000a]/30 border border-[#ffb4ab]/35 flex items-center justify-center">
            <span className="material-symbols-outlined text-[28px] text-[#ffb4ab]">
              error
            </span>
          </div>
          <h1 className="font-sans text-2xl font-bold text-[#e2e2e2] mb-2">
            Could not load study word
          </h1>
          <p className="font-sans text-sm md:text-base text-[#ffb4ab] max-w-md mx-auto mb-7">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void fetchDaily(normalizedChapters, chaptersKey)}
            className="cta-primary px-7 py-3 rounded-full text-sm font-semibold inline-flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            <span>Try Again</span>
          </button>
        </section>
      ) : isAllLearned ? (
        <section
          aria-label="All words learned"
          className="w-full max-w-[760px] hero-glass p-8 md:p-12 text-center"
        >
          <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-[#002f33] border border-[#00a0aa]/70 flex items-center justify-center">
            <span className="material-symbols-outlined text-[34px] text-[#00dbe9]">
              check_circle
            </span>
          </div>
          <h1 className="font-sans text-3xl md:text-4xl font-bold tracking-tight text-[#e2e2e2] mb-3">
            All caught up
          </h1>
          <p className="font-sans text-base md:text-lg text-[#e5bcc4] max-w-md mx-auto mb-8">
            All words in the selected chapters are already learned.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoToPractice}
              className="cta-primary px-8 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[20px]">bolt</span>
              <span>Go to Practice</span>
            </button>
            {normalizedChapters.length > 0 && (
              <button
                type="button"
                onClick={() => onChaptersChange([])}
                className="cta-secondary px-6 py-3.5 rounded-full text-sm font-medium inline-flex items-center gap-2"
              >
                <span>Show All Chapters</span>
              </button>
            )}
          </div>
        </section>
      ) : word ? (
        <>
          <section
            key={word.id}
            aria-label="Vocabulary Study Card"
            className="w-full max-w-[760px] hero-glass p-8 md:p-10"
          >
            {/* Header pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#ffb1c3]/15 text-[#ffb1c3] border border-[#ffb1c3]/30">
                  {wordSource === 'daily' ? 'Word of the Day' : 'Extra Random Word'}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#1b1b1b] text-[#e5bcc4] border border-[#5c3f45]/40">
                  Ch. {word.chapterNumber} · {word.chapterTitle}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {word.isCustom && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#ffb1c3]/10 text-[#ffb1c3] border border-[#ffb1c3]/25">
                    Custom
                  </span>
                )}
                <span className="px-3 py-1 rounded-full text-[11px] font-sans font-semibold tracking-wider bg-[#1b1b1b] text-[#e5bcc4] border border-[#5c3f45]/40">
                  {word.partOfSpeech}
                </span>
              </div>
            </div>

            {/* Always-visible main word + English meaning */}
            <div className={hasExample ? 'mb-7' : 'mb-8'}>
              <div className="flex flex-wrap items-center gap-3.5 mb-3">
                <GenderBadge article={word.article} size="lg" />
                <h1 className="font-sans text-[36px] md:text-[48px] font-bold leading-tight tracking-tight text-[#e2e2e2] break-words">
                  {word.germanWord}
                </h1>
                <SpeakButton
                  text={
                    word.article && !word.article.includes('/')
                      ? `${word.article} ${word.germanWord}`
                      : word.germanWord
                  }
                />
                {hasPlural && (
                  <span
                    title="Plural form"
                    className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#1b1b1b] text-[#e5bcc4] border border-[#5c3f45]/40 self-center"
                  >
                    {word.pluralForm}
                  </span>
                )}
              </div>

              {hasVerbForms && (
                <div className="mb-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-sans font-medium bg-[#1b1b1b] text-[#00dbe9] border border-[#00a0aa]/40">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00dbe9]/80" />
                    {word.verbForms}
                  </span>
                </div>
              )}

              <p className="font-sans text-[24px] leading-snug font-normal text-[#e5bcc4]">
                {word.englishMeaning}
              </p>
            </div>

            {/* Optional inset example block */}
            {hasExample && (
              <div className={`inset-example p-5 ${hasExampleDe ? 'mb-7' : 'mb-4'}`}>
                {hasExampleDe && (
                  <div
                    className={`flex items-start justify-between gap-3 ${
                      hasExampleEn ? 'mb-1.5' : ''
                    }`}
                  >
                    <p className="font-sans text-base md:text-lg font-medium text-[#e2e2e2]">
                      {word.exampleDe}
                    </p>
                    <SpeakButton
                      text={word.exampleDe!}
                      size="sm"
                      label="Play example sentence"
                    />
                  </div>
                )}
                {hasExampleEn && (
                  <p className="font-sans text-sm md:text-base text-[#e5bcc4]">
                    {word.exampleEn}
                  </p>
                )}
              </div>
            )}

            {!hasExampleDe && (
              <div className="mb-7">
                <AiExampleButton
                  wordId={word.id}
                  onGenerated={(exampleDe, exampleEn) =>
                    onSessionChange((prev) =>
                      prev.word && prev.word.id === word.id
                        ? { ...prev, word: { ...prev.word, exampleDe, exampleEn } }
                        : prev
                    )
                  }
                  disabled={isBusy}
                />
              </div>
            )}

            {/* Metadata footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {reviewStatus?.isLearned ? (
                <span className="text-[12px] leading-4 text-[#9e8d91] tabular-nums">
                  Learned
                  {reviewStatus.detail ? (
                    <>
                      {' · '}
                      {reviewStatus.isDue ? (
                        <span className="text-[#00dbe9] font-medium">
                          {reviewStatus.detail}
                        </span>
                      ) : (
                        reviewStatus.detail
                      )}
                    </>
                  ) : null}
                </span>
              ) : (
                <span className="text-[12px] leading-4 text-[#9e8d91] tabular-nums">
                  Unlearned
                </span>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#1b1b1b] text-[#e5bcc4] border border-[#5c3f45]/35 tabular-nums">
                  <span className="text-[#00dbe9] font-semibold">
                    {word.correctCount}
                  </span>{' '}
                  correct ·{' '}
                  <span className="text-[#ffb1c3] font-semibold">
                    {word.incorrectCount}
                  </span>{' '}
                  incorrect
                </span>
              </div>
            </div>
          </section>

          {/* Action bar */}
          <div className="w-full max-w-[760px] mt-7 flex flex-wrap items-center justify-center gap-4">
            {word.isLearned ? (
              <div
                aria-label="Word status: Learned"
                className="px-6 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2 bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] text-[#e2e2e2] select-none"
              >
                <span className="material-symbols-outlined text-[20px] text-[#00dbe9]">
                  check_circle
                </span>
                <span>Learned</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleMarkLearned()}
                className="cta-primary px-7 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[20px]">
                  check
                </span>
                <span>{isMutating ? 'Saving...' : 'Mark as Learned'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleNextRandom()}
              className="cta-secondary px-6 py-3.5 rounded-full text-sm font-medium inline-flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[20px] text-[#e5bcc4]">
                shuffle
              </span>
              <span>{isFetchingRandom ? 'Loading...' : 'Next Random Word'}</span>
            </button>
          </div>

          {actionError && (
            <div
              role="alert"
              className="error-container w-full max-w-[760px] mt-5 rounded-2xl px-5 py-3 flex items-center gap-2.5 bg-[#93000a]/25 border border-[#ffb4ab]/35 text-[#ffb4ab] text-sm"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">
                error
              </span>
              <span>{actionError}</span>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
