import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { ApiError, getChapters } from './api/client';
import { Navbar } from './components/Navbar';
import { SkeletonShell } from './components/SkeletonShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { ChaptersPage } from './pages/ChaptersPage';
import { LandingPage } from './pages/LandingPage';
import { LearnPage, type LearnSessionState } from './pages/LearnPage';
import {
  PracticePage,
  type PracticeSessionState,
} from './pages/PracticePage';
import { ProfilePage } from './pages/ProfilePage';
import { StatsPage } from './pages/StatsPage';
import { WordBankPage } from './pages/WordBankPage';
import type { ChapterResponse, QuizScope } from './types/api';

const VALID_QUIZ_SCOPES: ReadonlySet<QuizScope> = new Set([
  'ALL',
  'YESTERDAY',
  'DUE',
  'WEAK',
]);

const CHAPTER_SCOPE_STORAGE_PREFIX = 'wortiq_a1_chapters_';
const ROUTE_TRANSITION_DURATION_MS = 180;

function createInitialLearnSession(): LearnSessionState {
  return {
    hasStarted: false,
    word: null,
    wordSource: 'daily',
    isAllLearned: false,
    loadedChaptersKey: null,
  };
}

function createInitialPracticeSession(): PracticeSessionState {
  return {
    hasStarted: false,
    scope: 'ALL',
    questionType: 'MIXED',
    limit: 10,
    limitInput: '10',
    customLimitOpen: false,
    quiz: null,
    currentIndex: 0,
    selectedAnswer: null,
    currentResult: null,
    sessionAnswers: [],
    isFinished: false,
    activeConfig: {
      scope: 'ALL',
      questionType: 'MIXED',
      limit: 10,
    },
  };
}

function normalizeChapterSelection(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
  const unique = Array.from(new Set(valid)).sort((a, b) => a - b);
  return unique.length >= 12 ? [] : unique;
}

function readStoredChapters(userId: number): number[] {
  try {
    const raw = window.sessionStorage.getItem(`${CHAPTER_SCOPE_STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    return normalizeChapterSelection(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeStoredChapters(userId: number, chapters: number[]): void {
  try {
    const normalized = normalizeChapterSelection(chapters);
    const key = `${CHAPTER_SCOPE_STORAGE_PREFIX}${userId}`;
    if (normalized.length === 0) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage access errors
  }
}

function parseScopeParam(raw: string | null): QuizScope | undefined {
  if (!raw) return undefined;
  const upper = raw.toUpperCase() as QuizScope;
  return VALID_QUIZ_SCOPES.has(upper) ? upper : undefined;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return 'Server is waking up or temporarily unreachable. Please wait a few seconds and try again.';
    }
    return err.message || 'Unable to load chapters. Please try again.';
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return 'Unable to load chapters. Please try again.';
}

interface PracticeRouteProps {
  session: PracticeSessionState;
  onSessionChange: React.Dispatch<React.SetStateAction<PracticeSessionState>>;
  deepLinkTrigger: { scope: QuizScope; nonce: number } | null;
  onConsumeDeepLink: () => void;
  onGoToLearn: () => void;
  onAttemptRecorded: () => void;
}

function PracticeRoute({
  session,
  onSessionChange,
  deepLinkTrigger,
  onConsumeDeepLink,
  onGoToLearn,
  onAttemptRecorded,
}: PracticeRouteProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawScope = searchParams.get('scope');
  const urlScope = parseScopeParam(rawScope);

  useEffect(() => {
    if (urlScope) {
      setSearchParams({}, { replace: true });
    }
  }, [urlScope, setSearchParams]);

  return (
    <PracticePage
      session={session}
      onSessionChange={onSessionChange}
      urlScope={urlScope}
      deepLinkTrigger={deepLinkTrigger}
      onConsumeDeepLink={onConsumeDeepLink}
      onGoToLearn={onGoToLearn}
      onAttemptRecorded={onAttemptRecorded}
    />
  );
}

function AppShell() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [learnChapters, setLearnChapters] = useState<number[]>([]);
  const [learnSession, setLearnSession] = useState<LearnSessionState>(
    createInitialLearnSession
  );
  const [practiceSession, setPracticeSession] = useState<PracticeSessionState>(
    createInitialPracticeSession
  );
  const [practiceDeepLink, setPracticeDeepLink] = useState<{
    scope: QuizScope;
    nonce: number;
  } | null>(null);

  const [chapters, setChapters] = useState<ChapterResponse[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState<boolean>(false);
  const [chaptersError, setChaptersError] = useState<string | null>(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState<number>(0);

  const chaptersRequestIdRef = useRef(0);
  const chaptersAbortRef = useRef<AbortController | null>(null);
  const deepLinkNonceRef = useRef(0);

  const fetchChapters = useCallback(async (showLoading: boolean) => {
    chaptersAbortRef.current?.abort();
    const controller = new AbortController();
    chaptersAbortRef.current = controller;
    const reqId = ++chaptersRequestIdRef.current;
    if (showLoading) {
      setChaptersLoading(true);
      setChaptersError(null);
    }

    try {
      const data = await getChapters(controller.signal);
      if (reqId !== chaptersRequestIdRef.current) return;
      setChapters(data);
      setChaptersError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (reqId !== chaptersRequestIdRef.current) return;
      if (showLoading) {
        setChaptersError(extractErrorMessage(err));
      }
    } finally {
      if (chaptersAbortRef.current === controller) {
        chaptersAbortRef.current = null;
      }
      if (reqId === chaptersRequestIdRef.current) {
        setChaptersLoading(false);
      }
    }
  }, []);

  const userId = user?.id ?? null;

  const updateLearnChapters = useCallback(
    (next: number[]) => {
      const normalized = normalizeChapterSelection(next);
      setLearnChapters(normalized);
      if (userId !== null) {
        writeStoredChapters(userId, normalized);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (userId === null) {
      chaptersAbortRef.current?.abort();
      chaptersRequestIdRef.current += 1;
      setChapters([]);
      setChaptersError(null);
      setChaptersLoading(false);
      setLearnChapters([]);
      setLearnSession(createInitialLearnSession());
      setPracticeSession(createInitialPracticeSession());
      setPracticeDeepLink(null);
      setStatsRefreshKey(0);
      return;
    }

    setLearnChapters(readStoredChapters(userId));
    setLearnSession(createInitialLearnSession());
    setPracticeSession(createInitialPracticeSession());
    setPracticeDeepLink(null);
    void fetchChapters(true);
    return () => {
      chaptersAbortRef.current?.abort();
    };
  }, [userId, fetchChapters]);

  const handleDataChanged = useCallback(() => {
    setStatsRefreshKey((prev) => prev + 1);
    void fetchChapters(false);
  }, [fetchChapters]);

  const handleRefreshChapters = useCallback(() => {
    void fetchChapters(true);
  }, [fetchChapters]);

  const handleLearnChapter = useCallback(
    (chapterNumber: number) => {
      updateLearnChapters([chapterNumber]);
      setLearnSession({
        hasStarted: true,
        word: null,
        wordSource: 'daily',
        isAllLearned: false,
        loadedChaptersKey: null,
      });
      navigate('/learn');
    },
    [navigate, updateLearnChapters]
  );

  const launchPracticeWithScope = useCallback(
    (scope: QuizScope) => {
      deepLinkNonceRef.current += 1;
      setPracticeDeepLink({ scope, nonce: deepLinkNonceRef.current });
      navigate('/practice');
    },
    [navigate]
  );

  const handleConsumePracticeDeepLink = useCallback(() => {
    setPracticeDeepLink(null);
  }, []);

  const handleGoToPracticeAll = useCallback(() => {
    launchPracticeWithScope('ALL');
  }, [launchPracticeWithScope]);

  const handlePracticeYesterday = useCallback(() => {
    launchPracticeWithScope('YESTERDAY');
  }, [launchPracticeWithScope]);

  const handlePracticeDue = useCallback(() => {
    launchPracticeWithScope('DUE');
  }, [launchPracticeWithScope]);

  if (authLoading) {
    return <SkeletonShell />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-[#131313] text-[#e2e2e2] relative pt-14 pb-24 md:pb-12">
      <div className="ambient-glow" />
      <Navbar />
      <main className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-6 pb-12">
        <Routes>
          <Route
            path="/learn"
            element={
              <LearnPage
                session={learnSession}
                onSessionChange={setLearnSession}
                selectedChapters={learnChapters}
                onChaptersChange={updateLearnChapters}
                onGoToPractice={handleGoToPracticeAll}
                onWordChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/practice"
            element={
              <PracticeRoute
                session={practiceSession}
                onSessionChange={setPracticeSession}
                deepLinkTrigger={practiceDeepLink}
                onConsumeDeepLink={handleConsumePracticeDeepLink}
                onGoToLearn={() => navigate('/learn')}
                onAttemptRecorded={handleDataChanged}
              />
            }
          />
          <Route
            path="/chapters"
            element={
              <ChaptersPage
                chapters={chapters}
                loading={chaptersLoading}
                error={chaptersError}
                onRefresh={handleRefreshChapters}
                onRetry={handleRefreshChapters}
                onLearnChapter={handleLearnChapter}
              />
            }
          />
          <Route
            path="/words"
            element={
              <WordBankPage
                chapters={chapters}
                onWordChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/stats"
            element={
              <StatsPage
                chapters={chapters}
                refreshKey={statsRefreshKey}
                onPracticeYesterday={handlePracticeYesterday}
                onPracticeDue={handlePracticeDue}
              />
            }
          />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/learn" replace />} />
        </Routes>
      </main>
    </div>
  );
}

const PUBLIC_ROUTE_PATHS: ReadonlySet<string> = new Set(['/', '/login']);

function RouteTransitionGate() {
  const { pathname, search } = useLocation();
  const modeSuffix = search.includes('mode=') ? search : '';
  const routeKey = `${pathname}${modeSuffix}`;
  const isInitialMount = useRef(true);
  const previousRouteRef = useRef({ key: routeKey, pathname });
  const timerRef = useRef<number | null>(null);
  const [transitionVariant, setTransitionVariant] = useState<
    'fullscreen' | 'content' | 'public-content' | null
  >(null);

  useLayoutEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      previousRouteRef.current = { key: routeKey, pathname };
      return;
    }

    if (previousRouteRef.current.key === routeKey) {
      return;
    }

    const prevPath = previousRouteRef.current.pathname;
    previousRouteRef.current = { key: routeKey, pathname };

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setTransitionVariant(null);
      return;
    }

    const bothAuthenticatedRoutes =
      !PUBLIC_ROUTE_PATHS.has(prevPath) && !PUBLIC_ROUTE_PATHS.has(pathname);
    const bothPublicRoutes =
      PUBLIC_ROUTE_PATHS.has(prevPath) && PUBLIC_ROUTE_PATHS.has(pathname);

    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }

    setTransitionVariant(
      bothAuthenticatedRoutes
        ? 'content'
        : bothPublicRoutes
          ? 'public-content'
          : 'fullscreen'
    );
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setTransitionVariant(null);
    }, ROUTE_TRANSITION_DURATION_MS);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [pathname, routeKey]);

  if (!transitionVariant) {
    return null;
  }

  return <SkeletonShell overlay variant={transitionVariant} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RouteTransitionGate />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/*" element={<AppShell />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
