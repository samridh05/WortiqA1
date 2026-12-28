import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { ChaptersPage } from './pages/ChaptersPage';
import { LandingPage } from './pages/LandingPage';
import { LearnPage } from './pages/LearnPage';
import { PracticePage } from './pages/PracticePage';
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
  onGoToLearn: () => void;
  onAttemptRecorded: () => void;
}

function PracticeRoute({
  onGoToLearn,
  onAttemptRecorded,
}: PracticeRouteProps) {
  const [searchParams] = useSearchParams();
  const initialScope = parseScopeParam(searchParams.get('scope'));

  return (
    <PracticePage
      initialScope={initialScope}
      onGoToLearn={onGoToLearn}
      onAttemptRecorded={onAttemptRecorded}
    />
  );
}

function AppShell() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [learnChapters, setLearnChapters] = useState<number[]>([]);
  const [chapters, setChapters] = useState<ChapterResponse[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState<boolean>(false);
  const [chaptersError, setChaptersError] = useState<string | null>(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState<number>(0);

  const chaptersRequestIdRef = useRef(0);
  const chaptersAbortRef = useRef<AbortController | null>(null);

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
      setStatsRefreshKey(0);
      return;
    }

    setLearnChapters(readStoredChapters(userId));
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
      navigate('/learn');
    },
    [navigate, updateLearnChapters]
  );

  const handleGoToPracticeAll = useCallback(() => {
    navigate('/practice?scope=ALL');
  }, [navigate]);

  const handlePracticeYesterday = useCallback(() => {
    navigate('/practice?scope=YESTERDAY');
  }, [navigate]);

  const handlePracticeDue = useCallback(() => {
    navigate('/practice?scope=DUE');
  }, [navigate]);

  if (authLoading) {
    return <DarkLoadingSurface />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-[#131313] text-[#e2e2e2] relative pb-24 md:pb-12">
      <div className="ambient-glow" />
      <Navbar />
      <main className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-6 pb-12">
        <Routes>
          <Route
            path="/learn"
            element={
              <LearnPage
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
          <Route path="*" element={<Navigate to="/learn" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function DarkLoadingSurface({ overlay = false }: { overlay?: boolean }) {
  return (
    <div
      aria-hidden={overlay || undefined}
      className={
        overlay
          ? 'fixed inset-0 z-[70] bg-[#131313] text-[#e2e2e2] flex items-center justify-center'
          : 'min-h-screen bg-[#131313] text-[#e2e2e2] relative flex items-center justify-center'
      }
    >
      <div className="ambient-glow" />
      <div className="relative z-10 flex flex-col items-center gap-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/wortiq-logo.png"
            alt="WortiqA1"
            className="w-7 h-7 rounded-lg object-cover border border-white/10 shrink-0"
          />
          <span className="font-sans text-xl font-semibold tracking-tight text-[#e2e2e2]">
            WortiqA1
          </span>
        </div>
        <div className="w-7 h-7 rounded-full border-2 border-[#5c3f45]/50 border-t-[#ffb1c3] animate-spin" />
      </div>
    </div>
  );
}

/**
 * Renders a brief, uniform dark #131313 overlay on route transitions without
 * unmounting routed pages or resetting AppShell state.
 */
function RouteTransitionGate() {
  const { pathname, search } = useLocation();
  const routeKey = `${pathname}${search}`;
  const isInitialMount = useRef(true);
  const previousRouteKeyRef = useRef(routeKey);
  const timerRef = useRef<number | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useLayoutEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      previousRouteKeyRef.current = routeKey;
      return;
    }

    if (previousRouteKeyRef.current === routeKey) {
      return;
    }

    previousRouteKeyRef.current = routeKey;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setIsTransitioning(false);
      return;
    }

    setIsTransitioning(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setIsTransitioning(false);
    }, ROUTE_TRANSITION_DURATION_MS);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [routeKey]);

  if (!isTransitioning) {
    return null;
  }

  return <DarkLoadingSurface overlay />;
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
