import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

export interface LearnPageProps {
  selectedChapters: number[];
  onChaptersChange: (chapters: number[]) => void;
  onGoToPractice: () => void;
  onWordChanged?: () => void;
}

type WordSource = 'daily' | 'random';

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

function formatLearnedDate(dateStr: string): string {
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const APP_TIMEZONE = 'Asia/Kolkata';

function getAppTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

function formatReviewChipLabel(dateStr: string): string {
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return `Next review: ${trimmed}`;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) return `Next review: ${trimmed}`;
  if (trimmed <= getAppTodayIso()) {
    return 'Due today';
  }
  const shortDate = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  return `Due ${shortDate}`;
}

function LearnCardSkeleton() {
  return (
    <section
      aria-label="Loading vocabulary card"
      aria-busy="true"
      className="w-full max-w-[760px] hero-glass p-8 md:p-10 animate-pulse"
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
  selectedChapters,
  onChaptersChange,
  onGoToPractice,
  onWordChanged,
}: LearnPageProps): JSX.Element {
  const [word, setWord] = useState<VocabWordResponse | null>(null);
  const [wordSource, setWordSource] = useState<WordSource>('daily');
  const [isAllLearned, setIsAllLearned] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingRandom, setIsFetchingRandom] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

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

  const clearTransitionTimer = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      requestIdRef.current += 1;
      clearTransitionTimer();
    };
  }, [clearTransitionTimer]);

  const applyWordPayload = useCallback(
    (data: DailyWordResponse, source: WordSource, animate: boolean) => {
      if (data.status === 'ALL_LEARNED' || !data.word) {
        setIsAllLearned(true);
        setWord(null);
        setWordSource(source);
        setIsTransitioning(false);
        return;
      }

      const nextWord = data.word;
      if (animate) {
        clearTransitionTimer();
        setIsTransitioning(true);
        transitionTimerRef.current = window.setTimeout(() => {
          setIsAllLearned(false);
          setWord(nextWord);
          setWordSource(source);
          setIsTransitioning(false);
          transitionTimerRef.current = null;
        }, 160);
      } else {
        setIsAllLearned(false);
        setWord(nextWord);
        setWordSource(source);
        setIsTransitioning(false);
      }
    },
    [clearTransitionTimer]
  );

  const fetchDaily = useCallback(
    async (chapters: number[]) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqId = ++requestIdRef.current;
      clearTransitionTimer();
      setIsLoading(true);
      setIsFetchingRandom(false);
      setIsMutating(false);
      setIsTransitioning(false);
      setLoadError(null);
      setActionError(null);

      try {
        const data = await getDailyWord(chapters, controller.signal);
        if (requestIdRef.current !== reqId) return;
        applyWordPayload(data, 'daily', false);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (requestIdRef.current !== reqId) return;
        setWord(null);
        setIsAllLearned(false);
        setLoadError(extractErrorMessage(err));
      } finally {
        if (requestIdRef.current === reqId) {
          setIsLoading(false);
        }
      }
    },
    [applyWordPayload, clearTransitionTimer]
  );

  useEffect(() => {
    void fetchDaily(normalizedChapters);
  }, [fetchDaily, normalizedChapters]);

  const handleMarkLearned = async () => {
    if (!word || word.isLearned || isMutating || isLoading || isFetchingRandom) return;

    const targetWord = word;
    const reqId = requestIdRef.current;
    setIsMutating(true);
    setActionError(null);

    try {
      const updated = await markWordLearned(targetWord.id);
      if (requestIdRef.current !== reqId) return;
      setWord(updated);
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
      applyWordPayload(data, 'random', true);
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

  const isBusy = isLoading || isFetchingRandom || isMutating || isTransitioning;

  const shortcutStateRef = useRef({
    canAct: false,
    canMarkLearned: false,
    handleMarkLearned,
    handleNextRandom,
  });
  const canAct = !isBusy && !loadError && !isAllLearned && word !== null;
  shortcutStateRef.current = {
    canAct,
    canMarkLearned: canAct && !word.isLearned,
    handleMarkLearned,
    handleNextRandom,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }
      if (!shortcutStateRef.current.canAct) return;
      const key = e.key.toLowerCase();
      if (key === 'l') {
        if (shortcutStateRef.current.canMarkLearned) {
          e.preventDefault();
          void shortcutStateRef.current.handleMarkLearned();
        }
      } else if (key === 'r') {
        e.preventDefault();
        void shortcutStateRef.current.handleNextRandom();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const hasPlural = Boolean(word?.pluralForm && word.pluralForm.trim().length > 0);
  const hasVerbForms = Boolean(word?.verbForms && word.verbForms.trim().length > 0);
  const hasExampleDe = Boolean(word?.exampleDe && word.exampleDe.trim().length > 0);
  const hasExampleEn = Boolean(word?.exampleEn && word.exampleEn.trim().length > 0);
  const hasExample = hasExampleDe || hasExampleEn;

  return (
    <div className="w-full flex flex-col items-center pt-4 md:pt-8 pb-6">
      <section aria-label="Chapter Filter" className="w-full max-w-[760px] mb-8">
        <ChapterFilterStrip
          selectedChapters={selectedChapters}
          onChange={onChaptersChange}
        />
      </section>

      {isLoading ? (
        <LearnCardSkeleton />
      ) : loadError ? (
        <section
          role="alert"
          className="error-container w-full max-w-[760px] rounded-[32px] p-8 md:p-10 text-center bg-[#1f1f1f]/75 border border-[#93000a]/80 backdrop-blur-2xl"
          style={{
            boxShadow:
              '0 0 24px rgba(147, 0, 10, 0.28), 0 24px 48px -12px rgba(0, 0, 0, 0.65)',
          }}
        >
          <div className="w-14 h-14 mx-auto mb-5 rounded-full bg-[#93000a]/30 border border-[#ffb4ab]/35 flex items-center justify-center">
            <span className="material-symbols-outlined text-[28px] text-[#ffb4ab]">
              error
            </span>
          </div>
          <h1 className="font-space text-2xl font-bold text-[#e2e2e2] mb-2">
            Could not load study word
          </h1>
          <p className="font-inter text-sm md:text-base text-[#ffb4ab] max-w-md mx-auto mb-7">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void fetchDaily(normalizedChapters)}
            className="cta-primary px-7 py-3 rounded-full text-sm font-bold inline-flex items-center gap-2 active:scale-95"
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
          <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-[#002f33] border border-[#00a0aa]/70 flex items-center justify-center cyan-glow">
            <span className="material-symbols-outlined text-[34px] text-[#00dbe9]">
              check_circle
            </span>
          </div>
          <h1 className="font-space text-3xl md:text-4xl font-bold tracking-tight text-[#e2e2e2] mb-3">
            All caught up
          </h1>
          <p className="font-inter text-base md:text-lg text-[#e5bcc4] max-w-md mx-auto mb-8">
            All words in the selected chapters are already learned.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoToPractice}
              className="cta-primary px-8 py-3.5 rounded-full text-sm font-bold inline-flex items-center gap-2 active:scale-95"
            >
              <span className="material-symbols-outlined text-[20px]">bolt</span>
              <span>Go to Practice</span>
            </button>
            {normalizedChapters.length > 0 && (
              <button
                type="button"
                onClick={() => onChaptersChange([])}
                className="cta-secondary px-6 py-3.5 rounded-full text-sm font-medium inline-flex items-center gap-2 active:scale-95"
              >
                <span>Show All Chapters</span>
              </button>
            )}
          </div>
        </section>
      ) : word ? (
        <>
          <section
            aria-label="Vocabulary Study Card"
            className={`w-full max-w-[760px] hero-glass p-8 md:p-10 transition-all duration-200 ease-out ${
              isTransitioning
                ? 'opacity-0 translate-y-1.5 scale-[0.99]'
                : 'opacity-100 translate-y-0 scale-100'
            }`}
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
                <span className="px-3 py-1 rounded-full text-[11px] font-space font-semibold tracking-wider bg-[#1b1b1b] text-[#e5bcc4] border border-[#5c3f45]/40">
                  {word.partOfSpeech}
                </span>
              </div>
            </div>

            {/* Always-visible main word + English meaning */}
            <div className={hasExample ? 'mb-7' : 'mb-8'}>
              <div className="flex flex-wrap items-center gap-3.5 mb-3">
                <GenderBadge article={word.article} size="lg" />
                <h1 className="font-space text-[36px] md:text-[48px] font-bold leading-tight tracking-tight text-[#e2e2e2] break-words">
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
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-space font-medium bg-[#1b1b1b] text-[#00dbe9] border border-[#00a0aa]/40">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00dbe9]/80" />
                    {word.verbForms}
                  </span>
                </div>
              )}

              <p className="font-inter text-[24px] leading-snug font-normal text-[#e5bcc4]">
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
                    <p className="font-inter text-base md:text-lg font-medium text-[#e2e2e2]">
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
                  <p className="font-inter text-sm md:text-base text-[#e5bcc4]">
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
                    setWord((prev) =>
                      prev && prev.id === word.id
                        ? { ...prev, exampleDe, exampleEn }
                        : prev
                    )
                  }
                  disabled={isBusy}
                />
              </div>
            )}

            {/* Metadata footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {word.isLearned ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#002f33] text-[#00dbe9] border border-[#00a0aa]/60">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00dbe9]" />
                      <span>
                        Learned
                        {word.learnedDate ? ` · ${formatLearnedDate(word.learnedDate)}` : ''}
                      </span>
                    </span>
                    {word.nextReviewDate && (
                      <span
                        title={`Next review: ${word.nextReviewDate}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#1b1b1b] text-[#7cf4ff] border border-[#00a0aa]/35"
                      >
                        <span className="material-symbols-outlined text-[13px] text-[#00dbe9]">
                          schedule
                        </span>
                        <span>{formatReviewChipLabel(word.nextReviewDate)}</span>
                      </span>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#1b1b1b] text-[#e5bcc4] border border-[#5c3f45]/40">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#e5bcc4]/70" />
                    <span>Unlearned</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#1b1b1b] text-[#e5bcc4] border border-[#5c3f45]/35">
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
                className="cta-primary px-7 py-3.5 rounded-full text-sm font-bold inline-flex items-center gap-2 active:scale-95"
              >
                <span
                  className={`material-symbols-outlined text-[20px] ${
                    isMutating ? 'animate-spin' : ''
                  }`}
                >
                  {isMutating ? 'progress_activity' : 'check'}
                </span>
                <span>{isMutating ? 'Saving...' : 'Mark as Learned'}</span>
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[#66002c]/15 border border-[#66002c]/25 text-[10px] font-space font-bold text-[#66002c] leading-none">
                  L
                </kbd>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleNextRandom()}
              className="cta-secondary px-6 py-3.5 rounded-full text-sm font-medium inline-flex items-center gap-2 active:scale-95"
            >
              <span className="material-symbols-outlined text-[20px] text-[#e5bcc4]">
                shuffle
              </span>
              <span>{isFetchingRandom ? 'Loading...' : 'Next Random Word'}</span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[#0e0e0e]/80 border border-[#5c3f45]/50 text-[10px] font-space font-medium text-[#e5bcc4] leading-none">
                R
              </kbd>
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
