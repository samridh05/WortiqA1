import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { ApiError, getQuiz, submitPracticeAnswer } from '../api/client';
import type {
  PartOfSpeech,
  PracticeSubmitResponse,
  QuestionType,
  QuizQuestionResponse,
  QuizResponse,
  QuizScope,
} from '../types/api';
import { GenderBadge } from '../components/GenderBadge';
import { SpeakButton } from '../components/SpeakButton';
import { AiTutorCard } from '../components/AiTutorCard';

export type PracticeTypeFilter = 'MIXED' | 'DE_TO_EN' | 'EN_TO_DE' | 'ARTICLE';

export interface PracticeSessionAnswer {
  question: QuizQuestionResponse;
  selectedAnswer: string;
  result: PracticeSubmitResponse;
}

export interface PracticeSessionState {
  hasStarted: boolean;
  scope: QuizScope;
  questionType: PracticeTypeFilter;
  limit: number;
  limitInput: string;
  customLimitOpen: boolean;
  quiz: QuizResponse | null;
  currentIndex: number;
  selectedAnswer: string | null;
  currentResult: PracticeSubmitResponse | null;
  sessionAnswers: PracticeSessionAnswer[];
  isFinished: boolean;
  activeConfig: {
    scope: QuizScope;
    questionType: PracticeTypeFilter;
    limit: number;
  };
}

export interface PracticePageProps {
  session: PracticeSessionState;
  onSessionChange: Dispatch<SetStateAction<PracticeSessionState>>;
  urlScope?: QuizScope;
  deepLinkTrigger?: { scope: QuizScope; nonce: number } | null;
  onConsumeDeepLink?: () => void;
  onGoToLearn: () => void;
  onAttemptRecorded?: () => void;
}

interface ParsedPrompt {
  article: string | null;
  word: string;
}

const SCOPE_OPTIONS: { value: QuizScope; label: string }[] = [
  { value: 'DUE', label: 'Due Today' },
  { value: 'WEAK', label: 'Weak Words' },
  { value: 'YESTERDAY', label: 'Yesterday' },
  { value: 'ALL', label: 'All Learned' },
];

const TYPE_OPTIONS: { value: PracticeTypeFilter; label: string }[] = [
  { value: 'MIXED', label: 'Mixed' },
  { value: 'DE_TO_EN', label: 'DE → EN' },
  { value: 'EN_TO_DE', label: 'EN → DE' },
  { value: 'ARTICLE', label: 'Article' },
];

const LIMIT_PRESETS = [5, 10, 15, 20] as const;

const ARTICLE_PREFIX_REGEX = /^(der\/die|der\/das|die\/das|der|die|das)\s+(.+)$/i;

function parseLeadingArticle(prompt: string): ParsedPrompt {
  const trimmed = prompt.trim();
  const match = trimmed.match(ARTICLE_PREFIX_REGEX);
  if (!match) {
    return { article: null, word: trimmed };
  }
  return {
    article: match[1].toLowerCase(),
    word: match[2],
  };
}

function clampLimit(raw: number): number {
  if (!Number.isFinite(raw)) return 10;
  return Math.min(100, Math.max(1, Math.round(raw)));
}

function formatQuestionType(type: QuestionType): string {
  switch (type) {
    case 'DE_TO_EN':
      return 'DE → EN';
    case 'EN_TO_DE':
      return 'EN → DE';
    case 'EN_TO_DE_TYPED':
      return 'TYPED';
    case 'ARTICLE':
      return 'ARTICLE';
  }
}

function formatScopeLabel(scope: QuizScope): string {
  return SCOPE_OPTIONS.find((opt) => opt.value === scope)?.label ?? 'All Learned';
}

function formatTypeFilterLabel(type: PracticeTypeFilter): string {
  return TYPE_OPTIONS.find((opt) => opt.value === type)?.label ?? 'Mixed';
}

function formatPartOfSpeech(pos: PartOfSpeech): string {
  return pos.charAt(0) + pos.slice(1).toLowerCase();
}

function formatNextReviewDate(dateStr: string): string {
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function getNextReviewLabel(intervalDays: number): string {
  if (intervalDays <= 1) return 'Review tomorrow';
  return `Next review in ${intervalDays} days`;
}

function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase();
}

function getArticleBaseClasses(article: string): string {
  switch (normalizeAnswer(article)) {
    case 'der':
      return 'bg-[#002f33] text-[#00dbe9] border border-[#00a0aa]/60 hover:border-[#00dbe9]';
    case 'die':
      return 'bg-[#590026] text-[#ffb1c3] border border-[#ff4b89]/60 hover:border-[#ffb1c3]';
    case 'das':
      return 'bg-[#4a4949] text-[#e5e2e1] border border-[#c8c6c5]/50 hover:border-[#e5e2e1]';
    default:
      return 'bg-[#2a2a2a] text-[#e2e2e2] border border-[#524346]/60 hover:border-[#ffb1c3]/50';
  }
}

export function PracticePage({
  session,
  onSessionChange,
  urlScope,
  deepLinkTrigger,
  onConsumeDeepLink,
  onGoToLearn,
  onAttemptRecorded,
}: PracticePageProps) {
  const {
    hasStarted,
    scope,
    questionType,
    limit,
    limitInput,
    customLimitOpen,
    quiz,
    currentIndex,
    selectedAnswer,
    currentResult,
    sessionAnswers,
    isFinished,
    activeConfig,
  } = session;

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const quizAbortRef = useRef<AbortController | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const handledDeepLinkNonceRef = useRef<number | null>(null);
  const handledUrlScopeRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      quizAbortRef.current?.abort();
      requestIdRef.current += 1;
    };
  }, []);

  const fetchQuiz = useCallback(
    async (opts: {
      scope: QuizScope;
      type: PracticeTypeFilter;
      limit: number;
    }) => {
      const nextScope = opts.scope;
      const nextType = opts.type;
      const nextLimit = clampLimit(opts.limit);

      quizAbortRef.current?.abort();
      const controller = new AbortController();
      quizAbortRef.current = controller;
      const reqId = ++requestIdRef.current;

      setIsLoading(true);
      setIsSubmitting(false);
      setFetchError(null);
      setSubmitError(null);

      onSessionChange((prev) => ({
        ...prev,
        hasStarted: true,
        scope: nextScope,
        questionType: nextType,
        limit: nextLimit,
        limitInput: String(nextLimit),
        currentIndex: 0,
        selectedAnswer: null,
        currentResult: null,
        sessionAnswers: [],
        isFinished: false,
        activeConfig: {
          scope: nextScope,
          questionType: nextType,
          limit: nextLimit,
        },
      }));

      const startedAt = Date.now();
      try {
        const data = await getQuiz({
          scope: nextScope,
          type: nextType,
          limit: nextLimit,
          signal: controller.signal,
        });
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
        if (controller.signal.aborted || reqId !== requestIdRef.current) return;
        onSessionChange((prev) => ({
          ...prev,
          quiz: data,
        }));
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (reqId !== requestIdRef.current) return;
        const message =
          err instanceof ApiError
            ? err.message
            : 'Unable to load practice questions. Please try again.';
        setFetchError(message);
      } finally {
        if (reqId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [onSessionChange]
  );

  // Deep link via Stats / Learn callback
  useEffect(() => {
    if (!deepLinkTrigger) return;
    if (handledDeepLinkNonceRef.current === deepLinkTrigger.nonce) return;
    handledDeepLinkNonceRef.current = deepLinkTrigger.nonce;
    onConsumeDeepLink?.();
    void fetchQuiz({
      scope: deepLinkTrigger.scope,
      type: questionType,
      limit,
    });
  }, [deepLinkTrigger, onConsumeDeepLink, fetchQuiz, questionType, limit]);

  // Direct URL query ?scope=... (consumed once)
  useEffect(() => {
    if (!urlScope || handledUrlScopeRef.current) return;
    handledUrlScopeRef.current = true;
    void fetchQuiz({
      scope: urlScope,
      type: questionType,
      limit,
    });
  }, [urlScope, fetchQuiz, questionType, limit]);

  const filtersDirty =
    hasStarted &&
    quiz !== null &&
    (scope !== activeConfig.scope ||
      questionType !== activeConfig.questionType ||
      limit !== activeConfig.limit);

  const handleScopeChange = (nextScope: QuizScope) => {
    onSessionChange((prev) => ({ ...prev, scope: nextScope }));
  };

  const handleTypeChange = (nextType: PracticeTypeFilter) => {
    onSessionChange((prev) => ({ ...prev, questionType: nextType }));
  };

  const handleLimitPreset = (preset: number) => {
    onSessionChange((prev) => ({
      ...prev,
      limit: preset,
      limitInput: String(preset),
      customLimitOpen: false,
    }));
  };

  const handleOpenCustomLimit = () => {
    onSessionChange((prev) => ({
      ...prev,
      customLimitOpen: true,
      limitInput: String(prev.limit),
    }));
    requestAnimationFrame(() => {
      customInputRef.current?.focus();
      customInputRef.current?.select();
    });
  };

  const handleLimitInputChange = (value: string) => {
    const parsed = parseInt(value, 10);
    onSessionChange((prev) => ({
      ...prev,
      limitInput: value,
      limit: Number.isNaN(parsed) ? prev.limit : clampLimit(parsed),
    }));
  };

  const handleLimitInputBlur = () => {
    const parsed = parseInt(limitInput, 10);
    const clamped = Number.isNaN(parsed) ? limit : clampLimit(parsed);
    onSessionChange((prev) => ({
      ...prev,
      limit: clamped,
      limitInput: String(clamped),
    }));
  };

  const handleStartQuiz = () => {
    const parsed = parseInt(limitInput, 10);
    const clamped = Number.isNaN(parsed) ? limit : clampLimit(parsed);
    void fetchQuiz({
      scope,
      type: questionType,
      limit: clamped,
    });
  };

  const handleSwitchToAllLearned = () => {
    void fetchQuiz({
      scope: 'ALL',
      type: questionType,
      limit,
    });
  };

  const currentQuestion: QuizQuestionResponse | null =
    quiz && quiz.questions.length > 0 && currentIndex < quiz.questions.length
      ? quiz.questions[currentIndex]
      : null;

  const answeredCount = sessionAnswers.length;
  const correctCount = sessionAnswers.filter((a) => a.result.correct).length;
  const missedAnswers = sessionAnswers.filter((a) => !a.result.correct);

  const handleSelectOption = async (option: string) => {
    if (!currentQuestion || isSubmitting || currentResult !== null) return;

    const reqId = requestIdRef.current;
    const submittedQuestion = currentQuestion;
    setIsSubmitting(true);
    setSubmitError(null);
    onSessionChange((prev) => ({
      ...prev,
      selectedAnswer: option,
    }));

    try {
      const res = await submitPracticeAnswer({
        wordId: submittedQuestion.wordId,
        questionType: submittedQuestion.questionType,
        selectedAnswer: option,
      });
      if (reqId !== requestIdRef.current) return;

      onSessionChange((prev) => ({
        ...prev,
        currentResult: res,
        sessionAnswers: [
          ...prev.sessionAnswers,
          {
            question: submittedQuestion,
            selectedAnswer: option,
            result: res,
          },
        ],
      }));
      onAttemptRecorded?.();
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      onSessionChange((prev) => ({
        ...prev,
        selectedAnswer: null,
      }));
      const message =
        err instanceof ApiError
          ? err.message
          : 'Could not record your answer. Please try again.';
      setSubmitError(message);
    } finally {
      if (reqId === requestIdRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleNext = () => {
    if (!quiz) return;
    setSubmitError(null);
    if (currentIndex + 1 >= quiz.questions.length) {
      onSessionChange((prev) => ({
        ...prev,
        isFinished: true,
      }));
    } else {
      onSessionChange((prev) => ({
        ...prev,
        currentIndex: prev.currentIndex + 1,
        selectedAnswer: null,
        currentResult: null,
      }));
    }
  };

  const isLastQuestion =
    quiz !== null && currentIndex + 1 >= quiz.questions.length;

  const progressPercent =
    quiz && quiz.questions.length > 0
      ? Math.round(
          ((currentIndex + (currentResult ? 1 : 0)) / quiz.questions.length) *
            100
        )
      : 0;

  const accuracyPercent =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  const renderPrompt = (q: QuizQuestionResponse) => {
    if (q.questionType === 'DE_TO_EN') {
      const parsed =
        q.partOfSpeech === 'NOUN'
          ? parseLeadingArticle(q.prompt)
          : { article: null, word: q.prompt.trim() };
      const speakText =
        parsed.article && !parsed.article.includes('/')
          ? `${parsed.article} ${parsed.word}`
          : parsed.word;
      return (
        <div className="py-3 flex flex-wrap items-center justify-center gap-3 text-center">
          {parsed.article && <GenderBadge article={parsed.article} size="lg" />}
          <h1 className="font-sans text-4xl sm:text-5xl font-bold text-[#e2e2e2] tracking-tight leading-tight">
            {parsed.word}
          </h1>
          <SpeakButton text={speakText} label={`Pronounce ${speakText}`} />
        </div>
      );
    }

    if (q.questionType === 'ARTICLE') {
      return (
        <div className="py-3 flex flex-col items-center justify-center gap-2 text-center">
          <span className="text-xs font-medium tracking-wide uppercase text-[#e5bcc4]">
            Select the article
          </span>
          <h1 className="font-sans text-4xl sm:text-5xl font-bold text-[#e2e2e2] tracking-tight leading-tight">
            {q.prompt}
          </h1>
        </div>
      );
    }

    return (
      <div className="py-3 flex flex-col items-center justify-center gap-2 text-center">
        <span className="text-xs font-medium tracking-wide uppercase text-[#e5bcc4]">
          Choose the German word
        </span>
        <h1 className="font-sans text-3xl sm:text-5xl font-bold text-[#e2e2e2] tracking-tight leading-tight">
          {q.prompt}
        </h1>
      </div>
    );
  };

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col items-center gap-7">
      {/* 1. Compact Setup / Filter Toolbar */}
      <section
        aria-label="Quiz Setup Toolbar"
        className="glass-surface w-full rounded-2xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Scope Pills */}
          <div
            role="group"
            aria-label="Quiz scope"
            className="flex flex-wrap items-center gap-2"
          >
            {SCOPE_OPTIONS.map((opt) => {
              const isActive = scope === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleScopeChange(opt.value)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#002f33]/90 text-[#00dbe9] border-[#00a0aa] font-semibold'
                      : 'bg-[#2a2a2a]/80 text-[#e5bcc4] border-[#524346]/40 hover:text-[#e2e2e2] hover:border-[#ffb1c3]/40'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Question Type Segmented Control (Typed removed) */}
          <div
            role="group"
            aria-label="Question type"
            className="inline-flex flex-wrap items-center bg-[#0e0e0e] p-1 rounded-full border border-[#524346]/40"
          >
            {TYPE_OPTIONS.map((opt) => {
              const isActive = questionType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleTypeChange(opt.value)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#353534] text-[#e2e2e2] font-semibold'
                      : 'text-[#e5bcc4] hover:text-[#e2e2e2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Clean Question Count Selector + Start Quiz CTA */}
          <div className="flex flex-wrap items-center gap-3 ml-auto">
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Question count"
                className="inline-flex items-center bg-[#0e0e0e] p-1 rounded-full border border-[#524346]/40"
              >
                {LIMIT_PRESETS.map((preset) => {
                  const isActive = !customLimitOpen && limit === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleLimitPreset(preset)}
                      className={`px-3 py-1 rounded-full text-xs font-medium tabular-nums transition-colors duration-150 ${
                        isActive
                          ? 'bg-[#353534] text-[#e2e2e2] font-semibold'
                          : 'text-[#e5bcc4] hover:text-[#e2e2e2]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={customLimitOpen}
                  onClick={handleOpenCustomLimit}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 ${
                    customLimitOpen
                      ? 'bg-[#353534] text-[#e2e2e2] font-semibold'
                      : 'text-[#e5bcc4] hover:text-[#e2e2e2]'
                  }`}
                >
                  Custom
                </button>
              </div>

              {customLimitOpen && (
                <input
                  ref={customInputRef}
                  type="number"
                  min={1}
                  max={100}
                  value={limitInput}
                  aria-label="Custom question count"
                  onChange={(e) => handleLimitInputChange(e.target.value)}
                  onBlur={handleLimitInputBlur}
                  className="w-16 px-2.5 py-1.5 rounded-full bg-[#0e0e0e] border border-[#ffb1c3]/50 text-center font-sans text-xs font-medium tabular-nums text-[#e2e2e2] focus:outline-none focus:border-[#ffb1c3]"
                />
              )}
            </div>

            <button
              type="button"
              onClick={handleStartQuiz}
              disabled={isLoading}
              className="cta-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-sm font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">play_arrow</span>
              <span>Start Quiz</span>
            </button>
          </div>
        </div>
      </section>

      {filtersDirty && quiz && (
        <div
          role="status"
          className="w-full max-w-[760px] rounded-xl bg-[#1c1b1b] border border-[#ffb1c3]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-[#e2e2e2]">
            <span className="material-symbols-outlined text-[18px] text-[#ffb1c3] shrink-0">
              tune
            </span>
            <span>
              Quiz settings updated. Click Start Quiz to load the new set.
            </span>
          </div>
          <button
            type="button"
            onClick={handleStartQuiz}
            disabled={isLoading}
            className="px-4 py-1.5 rounded-lg bg-[#ffb1c3] text-[#521f2e] text-xs font-semibold hover:brightness-105 shrink-0"
          >
            Start Quiz
          </button>
        </div>
      )}

      {/* 2. First-Visit Pre-Quiz Start Card */}
      {!hasStarted && !isLoading && !fetchError && (
        <section
          aria-label="Start Practice"
          className="w-full max-w-[760px] rounded-2xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-8 sm:p-12 text-center flex flex-col items-center"
        >
          <span className="text-xs font-medium text-[#00dbe9] tracking-wide">
            Practice Session Ready
          </span>
          <h1 className="mt-3 font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-[#e2e2e2]">
            Ready to quiz your learned words?
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-[#d6c2c5] tabular-nums">
            {formatScopeLabel(scope)} · {formatTypeFilterLabel(questionType)} ·{' '}
            {limit} {limit === 1 ? 'question' : 'questions'}
          </p>
          <button
            type="button"
            onClick={handleStartQuiz}
            className="mt-7 cta-primary inline-flex items-center gap-2 px-7 py-3 rounded-full text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[19px]">play_arrow</span>
            <span>Start Quiz</span>
          </button>
        </section>
      )}

      {/* 3. Error State Banner */}
      {fetchError && (
        <div
          role="alert"
          className="w-full max-w-[760px] rounded-2xl bg-[#93000a]/80 border border-[#ffb4ab]/60 px-5 py-4 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 text-[#ffdad6]">
            <span className="material-symbols-outlined text-[#ffb4ab] text-[22px]">
              error
            </span>
            <div>
              <p className="text-sm font-semibold text-[#ffdad6]">
                Could not load quiz
              </p>
              <p className="text-xs text-[#ffb4ab]">{fetchError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleStartQuiz}
            disabled={isLoading}
            className="px-4 py-1.5 rounded-full bg-[#ffb4ab] text-[#690005] text-xs font-semibold hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4. Loading State (Blank dark skeleton boxes) */}
      {isLoading && (
        <section
          aria-label="Loading Quiz"
          aria-busy="true"
          className="hero-glass w-full max-w-[760px] p-8 sm:p-10 space-y-6"
        >
          <div className="flex items-center justify-between">
            <div className="h-4 w-32 rounded-full bg-[#2a2a2a]" />
            <div className="h-6 w-36 rounded-full bg-[#2a2a2a]" />
          </div>
          <div className="h-14 w-56 mx-auto rounded-2xl bg-[#2a2a2a]" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="h-16 rounded-2xl bg-[#2a2a2a]" />
            <div className="h-16 rounded-2xl bg-[#2a2a2a]" />
            <div className="h-16 rounded-2xl bg-[#2a2a2a]" />
            <div className="h-16 rounded-2xl bg-[#2a2a2a]" />
          </div>
        </section>
      )}

      {/* 5. Empty States */}
      {hasStarted && !isLoading && !fetchError && quiz && quiz.questions.length === 0 && (
        <section
          aria-label="Empty Practice State"
          className="hero-glass w-full max-w-[760px] p-8 sm:p-12 text-center flex flex-col items-center gap-5"
        >
          {quiz.emptyReason === 'NO_DUE_WORDS' ? (
            <>
              <div className="w-16 h-16 rounded-full bg-[#2a2a2a] border border-[#00dbe9]/35 flex items-center justify-center">
                <span className="material-symbols-outlined text-[30px] text-[#00dbe9]">
                  event_available
                </span>
              </div>
              <div className="space-y-2 max-w-md">
                <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#e2e2e2]">
                  No reviews due today
                </h2>
                <p className="text-sm text-[#e5bcc4] leading-relaxed">
                  {questionType === 'ARTICLE'
                    ? 'No singular nouns are due for Article review today — everything you have learned is scheduled for a future day.'
                    : 'Everything you have learned is scheduled for a future review day.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSwitchToAllLearned}
                  className="cta-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">all_inclusive</span>
                  <span>Switch to All Learned</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToLearn}
                  className="cta-secondary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium"
                >
                  <span>Go to Learn Mode</span>
                </button>
              </div>
            </>
          ) : quiz.emptyReason === 'NO_WEAK_WORDS' ? (
            <>
              <div className="w-16 h-16 rounded-full bg-[#2a2a2a] border border-[#00dbe9]/35 flex items-center justify-center">
                <span className="material-symbols-outlined text-[30px] text-[#00dbe9]">
                  verified
                </span>
              </div>
              <div className="space-y-2 max-w-md">
                <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#e2e2e2]">
                  No weak words right now
                </h2>
                <p className="text-sm text-[#e5bcc4] leading-relaxed">
                  {questionType === 'ARTICLE'
                    ? 'No singular nouns with missed attempts have accuracy under 70% right now.'
                    : 'None of your learned words have accuracy under 70% with missed attempts.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSwitchToAllLearned}
                  className="cta-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">all_inclusive</span>
                  <span>Switch to All Learned</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToLearn}
                  className="cta-secondary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium"
                >
                  <span>Go to Learn Mode</span>
                </button>
              </div>
            </>
          ) : quiz.emptyReason === 'NO_WORDS_YESTERDAY' ? (
            <>
              <div className="w-16 h-16 rounded-full bg-[#2a2a2a] border border-[#00dbe9]/35 flex items-center justify-center">
                <span className="material-symbols-outlined text-[30px] text-[#00dbe9]">
                  calendar_today
                </span>
              </div>
              <div className="space-y-2 max-w-md">
                <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#e2e2e2]">
                  No words learned yesterday
                </h2>
                <p className="text-sm text-[#e5bcc4] leading-relaxed">
                  {questionType === 'ARTICLE'
                    ? 'Yesterday’s filter returned 0 eligible singular nouns for Article quizzes.'
                    : 'Yesterday’s filter returned 0 learned words.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSwitchToAllLearned}
                  className="cta-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">all_inclusive</span>
                  <span>Switch to All Learned</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToLearn}
                  className="cta-secondary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium"
                >
                  <span>Go to Learn Mode</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-[#2a2a2a] border border-[#ffb1c3]/35 flex items-center justify-center">
                <span className="material-symbols-outlined text-[30px] text-[#ffb1c3]">
                  school
                </span>
              </div>
              <div className="space-y-2 max-w-md">
                <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#e2e2e2]">
                  No learned words match this filter
                </h2>
                <p className="text-sm text-[#e5bcc4] leading-relaxed">
                  {questionType === 'ARTICLE'
                    ? 'Mark singular nouns with a der/die/das article as learned to unlock Article practice.'
                    : 'Learn vocabulary in Learn Mode to build your personal practice deck.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onGoToLearn}
                  className="cta-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">auto_stories</span>
                  <span>Go to Learn Mode</span>
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* 6. Active Quiz Card */}
      {hasStarted && !isLoading && !fetchError && quiz && !isFinished && currentQuestion && (
        <section
          key={`${currentIndex}-${currentQuestion.wordId}`}
          aria-label="Active Quiz Question"
          className="hero-glass w-full max-w-[760px] overflow-hidden"
        >
          {/* Top Progress Bar */}
          <div className="w-full h-1.5 bg-[#0e0e0e]">
            <div
              className="h-full bg-gradient-to-r from-[#ff4b89] to-[#00dbe9] rounded-r-full"
              style={{ width: `${Math.max(4, progressPercent)}%` }}
            />
          </div>

          <div className="p-6 sm:p-8 space-y-7">
            {/* Quiet Inline Hairline Context Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e2e2e2]/[0.08]">
              <span className="text-[12px] font-medium text-[#e5bcc4] tabular-nums">
                Question {currentIndex + 1} of {quiz.questions.length}
              </span>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#9e8c8f] tabular-nums">
                <span>Practice</span>
                <span aria-hidden="true">·</span>
                <span>Learned deck</span>
                <span aria-hidden="true">·</span>
                <span>
                  <span className="text-[#00dbe9] font-semibold">{correctCount}</span> /{' '}
                  {answeredCount} correct
                </span>
              </div>
            </div>

            {/* Header Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-lg font-sans text-xs font-semibold ${
                  currentQuestion.questionType === 'ARTICLE'
                    ? 'bg-[#00dbe9]/15 text-[#7cf4ff] border border-[#00a0aa]/30'
                    : 'bg-[#ff4b89]/15 text-[#ffd9e0] border border-[#ffb1c3]/25'
                }`}
              >
                {formatQuestionType(currentQuestion.questionType)}
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#2a2a2a] text-[#e5bcc4] font-sans text-xs font-medium tabular-nums border border-[#524346]/30">
                Ch. {currentQuestion.chapterNumber}
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#2a2a2a] text-[#c8c6c5] font-sans text-xs font-medium border border-[#524346]/30">
                {formatPartOfSpeech(currentQuestion.partOfSpeech)}
              </span>
            </div>

            {/* Prompt */}
            {renderPrompt(currentQuestion)}

            {/* Submit Error Inline Banner */}
            {submitError && (
              <div
                role="alert"
                className="rounded-xl bg-[#93000a]/80 border border-[#ffb4ab]/60 px-4 py-2.5 flex items-center gap-2.5 text-xs text-[#ffdad6]"
              >
                <span className="material-symbols-outlined text-[#ffb4ab] text-[18px]">
                  error
                </span>
                <span>{submitError}</span>
              </div>
            )}

            {/* Answer Options */}
            {currentQuestion.questionType === 'ARTICLE' ? (
              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                {currentQuestion.options.map((option) => {
                  const isSelected = selectedAnswer === option;
                  const isRevealed = currentResult !== null;
                  const isCanonicalCorrect =
                    isRevealed &&
                    normalizeAnswer(option) ===
                      normalizeAnswer(currentResult.correctAnswer);
                  const isWrongPick =
                    isRevealed && isSelected && !currentResult.correct;

                  let stateClass = getArticleBaseClasses(option);
                  if (isRevealed) {
                    if (isCanonicalCorrect) {
                      stateClass =
                        'bg-[#002f33] text-[#00dbe9] border-2 border-[#00dbe9]';
                    } else if (isWrongPick) {
                      stateClass =
                        'bg-[#93000a]/80 text-[#ffdad6] border-2 border-[#ffb4ab]';
                    } else {
                      stateClass =
                        'bg-[#1c1b1b] text-[#9e8c8f] border border-[#524346]/30 opacity-50';
                    }
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={isSubmitting || isRevealed}
                      onClick={() => void handleSelectOption(option)}
                      className={`py-4 sm:py-5 px-3 rounded-2xl font-sans text-xl sm:text-2xl font-bold flex items-center justify-center gap-2 transition-colors duration-150 ${stateClass} ${
                        !isRevealed && !isSubmitting
                          ? 'cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      <span>{option}</span>
                      {isCanonicalCorrect && (
                        <span
                          className="material-symbols-outlined text-[#00dbe9] text-[22px]"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        >
                          check_circle
                        </span>
                      )}
                      {isWrongPick && (
                        <span
                          className="material-symbols-outlined text-[#ffb4ab] text-[22px]"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        >
                          cancel
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                {currentQuestion.options.map((option) => {
                  const isSelected = selectedAnswer === option;
                  const isRevealed = currentResult !== null;
                  const isCanonicalCorrect =
                    isRevealed &&
                    normalizeAnswer(option) ===
                      normalizeAnswer(currentResult.correctAnswer);
                  const isWrongPick =
                    isRevealed && isSelected && !currentResult.correct;

                  let stateClass =
                    'bg-[#2a2a2a]/65 border border-[#524346]/40 text-[#e2e2e2] hover:border-[#ffb1c3]/55 hover:bg-[#2a2a2a]';
                  if (isSubmitting && isSelected) {
                    stateClass =
                      'bg-[#2a2a2a] border-2 border-[#ffb1c3]/70 text-[#e2e2e2]';
                  } else if (isRevealed) {
                    if (isCanonicalCorrect) {
                      stateClass =
                        'bg-[#002f33]/80 border-2 border-[#00dbe9] text-[#e2e2e2]';
                    } else if (isWrongPick) {
                      stateClass =
                        'bg-[#93000a]/75 border-2 border-[#ffb4ab] text-[#ffdad6]';
                    } else {
                      stateClass =
                        'bg-[#1c1b1b]/80 border border-[#524346]/25 text-[#9e8c8f] opacity-60';
                    }
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={isSubmitting || isRevealed}
                      onClick={() => void handleSelectOption(option)}
                      className={`flex items-center justify-between gap-3 p-4 sm:p-5 rounded-2xl text-left transition-colors duration-150 ${stateClass} ${
                        !isRevealed && !isSubmitting
                          ? 'cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      <span className="text-base font-medium leading-snug min-w-0">
                        {option}
                      </span>
                      {isCanonicalCorrect && (
                        <span
                          className="material-symbols-outlined text-[#00dbe9] text-[22px] shrink-0"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        >
                          check_circle
                        </span>
                      )}
                      {isWrongPick && (
                        <span
                          className="material-symbols-outlined text-[#ffb4ab] text-[22px] shrink-0"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        >
                          cancel
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Inset Feedback Strip (shown after submission) */}
            {currentResult && (
              <div className="inset-example p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {currentResult.correct ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#00dbe9]">
                          <span
                            className="material-symbols-outlined text-[18px]"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            check_circle
                          </span>
                          Correct!
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffb4ab]">
                          <span
                            className="material-symbols-outlined text-[18px]"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            cancel
                          </span>
                          Not quite
                        </span>
                      )}
                      <span className="text-[#524346]">·</span>
                      <span className="text-xs text-[#e5bcc4]">
                        Answer:{' '}
                        <span className="font-semibold text-[#7cf4ff]">
                          {currentResult.correctAnswer}
                        </span>
                      </span>
                      {currentResult.word.nextReviewDate && (
                        <span
                          title={`Scheduled for ${currentResult.word.nextReviewDate}`}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-sans text-[11px] font-medium bg-[#002f33]/75 text-[#7cf4ff] border border-[#00a0aa]/40 tabular-nums"
                        >
                          <span className="material-symbols-outlined text-[13px] text-[#00dbe9]">
                            schedule
                          </span>
                          <span>
                            {getNextReviewLabel(currentResult.word.intervalDays)}
                          </span>
                          <span className="text-[#e5bcc4]/80">
                            ({formatNextReviewDate(currentResult.word.nextReviewDate)})
                          </span>
                        </span>
                      )}
                    </div>

                    {/* Word details from res.word */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#e5bcc4]">
                      <GenderBadge article={currentResult.word.article} size="sm" />
                      <span className="font-sans font-semibold text-[#e2e2e2] text-sm">
                        {currentResult.word.germanWord}
                      </span>
                      <SpeakButton
                        text={
                          currentResult.word.article &&
                          !currentResult.word.article.includes('/')
                            ? `${currentResult.word.article} ${currentResult.word.germanWord}`
                            : currentResult.word.germanWord
                        }
                        size="sm"
                        label={`Pronounce ${currentResult.word.germanWord}`}
                      />
                      <span className="text-[#9e8c8f]">—</span>
                      <span className="text-[#e5e2e1]">
                        {currentResult.word.englishMeaning}
                      </span>
                      {currentResult.word.pluralForm && (
                        <>
                          <span className="text-[#524346]">·</span>
                          <span>
                            Pl.{' '}
                            <span className="text-[#e2e2e2] font-medium">
                              {currentResult.word.pluralForm}
                            </span>
                          </span>
                        </>
                      )}
                      {currentResult.word.verbForms && (
                        <>
                          <span className="text-[#524346]">·</span>
                          <span className="text-[#e2e2e2]">
                            {currentResult.word.verbForms}
                          </span>
                        </>
                      )}
                    </div>

                    {(currentResult.word.exampleDe ||
                      currentResult.word.exampleEn) && (
                      <div className="pt-2 border-t border-[#5c3f45]/25 space-y-0.5 text-xs">
                        {currentResult.word.exampleDe && (
                          <div className="flex items-start gap-2">
                            <p className="text-[#e2e2e2] italic">
                              “{currentResult.word.exampleDe}”
                            </p>
                            <SpeakButton
                              text={currentResult.word.exampleDe}
                              size="sm"
                              label="Play example sentence"
                              className="shrink-0 -mt-0.5"
                            />
                          </div>
                        )}
                        {currentResult.word.exampleEn && (
                          <p className="text-[#e5bcc4]">
                            {currentResult.word.exampleEn}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="cta-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-semibold shrink-0"
                  >
                    <span>
                      {isLastQuestion ? 'View Summary' : 'Next Question'}
                    </span>
                    <span className="material-symbols-outlined text-[18px]">
                      arrow_forward
                    </span>
                  </button>
                </div>

                {!currentResult.correct && (
                  <div className="pt-3 border-t border-[#5c3f45]/25">
                    <AiTutorCard
                      wordId={currentQuestion.wordId}
                      questionType={currentQuestion.questionType}
                      selectedAnswer={selectedAnswer ?? ''}
                      correctAnswer={currentResult.correctAnswer}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 7. Quiz Summary State */}
      {hasStarted && !isLoading && !fetchError && quiz && isFinished && (
        <section
          aria-label="Quiz Summary"
          className="hero-glass w-full max-w-[760px] overflow-hidden"
        >
          <div className="w-full h-1.5 bg-gradient-to-r from-[#ff4b89] to-[#00dbe9]" />

          <div className="p-6 sm:p-10 space-y-7">
            <div className="text-center space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2a2a2a] border border-[#524346]/40 text-[11px] font-medium text-[#e5bcc4]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00dbe9]" />
                Session Complete
              </span>
              <h2 className="font-sans text-3xl sm:text-4xl font-bold text-[#e2e2e2] pt-1">
                {accuracyPercent === 100
                  ? 'Ausgezeichnet!'
                  : accuracyPercent >= 70
                    ? 'Great practice session'
                    : 'Keep building your recall'}
              </h2>
              <p className="text-sm text-[#e5bcc4]">
                You answered{' '}
                <span className="text-[#e2e2e2] font-semibold tabular-nums">
                  {correctCount} of {answeredCount}
                </span>{' '}
                learned {answeredCount === 1 ? 'word' : 'words'} correctly.
              </p>
            </div>

            {/* Score Metrics Row */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <div className="inset-example p-4 text-center">
                <p className="text-[11px] uppercase tracking-wider text-[#e5bcc4]">
                  Score
                </p>
                <p className="font-sans text-2xl sm:text-3xl font-bold tabular-nums text-[#e2e2e2] mt-1">
                  {correctCount}
                  <span className="text-[#9e8c8f] text-lg font-medium">
                    /{answeredCount}
                  </span>
                </p>
              </div>
              <div className="inset-example p-4 text-center">
                <p className="text-[11px] uppercase tracking-wider text-[#e5bcc4]">
                  Accuracy
                </p>
                <p className="font-sans text-2xl sm:text-3xl font-bold tabular-nums text-[#00dbe9] mt-1">
                  {accuracyPercent}%
                </p>
              </div>
              <div className="inset-example p-4 text-center">
                <p className="text-[11px] uppercase tracking-wider text-[#e5bcc4]">
                  Missed
                </p>
                <p
                  className={`font-sans text-2xl sm:text-3xl font-bold tabular-nums mt-1 ${
                    missedAnswers.length > 0
                      ? 'text-[#ffb4ab]'
                      : 'text-[#e2e2e2]'
                  }`}
                >
                  {missedAnswers.length}
                </p>
              </div>
            </div>

            {/* Missed Words Review */}
            {missedAnswers.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#e5bcc4]">
                  Words to review ({missedAnswers.length})
                </h3>
                <ul className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {missedAnswers.map((item, idx) => (
                    <li
                      key={`${item.question.wordId}-${item.question.questionType}-${idx}`}
                      className="inset-example px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <GenderBadge
                          article={item.result.word.article}
                          size="sm"
                        />
                        <span className="font-sans font-semibold text-[#e2e2e2] text-sm">
                          {item.result.word.germanWord}
                        </span>
                        <span className="text-[#9e8c8f] text-xs">—</span>
                        <span className="text-xs text-[#e5e2e1]">
                          {item.result.word.englishMeaning}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#2a2a2a] font-sans text-[10px] font-medium text-[#c8c6c5]">
                          {formatQuestionType(item.question.questionType)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[#ffb4ab] line-through">
                          {item.selectedAnswer}
                        </span>
                        <span className="material-symbols-outlined text-[14px] text-[#9e8c8f]">
                          arrow_forward
                        </span>
                        <span className="text-[#00dbe9] font-semibold">
                          {item.result.correctAnswer}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="inset-example px-5 py-4 flex items-center justify-center gap-2.5 text-sm text-[#00dbe9]">
                <span
                  className="material-symbols-outlined text-[20px]"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  check_circle
                </span>
                <span className="font-medium">
                  Perfect round — zero missed words!
                </span>
              </div>
            )}

            {/* Summary CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleStartQuiz}
                className="cta-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">
                  replay
                </span>
                <span>Practice Again</span>
              </button>
              <button
                type="button"
                onClick={onGoToLearn}
                className="cta-secondary inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-medium"
              >
                <span>Back to Learn</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
