import { useEffect, useMemo, useState } from 'react';
import { ApiError, exportProgress, getStats } from '../api/client';
import type { ChapterResponse, StatsResponse } from '../types/api';

export interface StatsPageProps {
  chapters: ChapterResponse[];
  refreshKey?: number;
  onPracticeYesterday: () => void;
  onPracticeDue: () => void;
}

const RING_RADIUS = 33;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatChapterNumber(num: number): string {
  return String(num).padStart(2, '0');
}

export function StatsPage({
  chapters,
  refreshKey = 0,
  onPracticeYesterday,
  onPracticeDue,
}: StatsPageProps): JSX.Element {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [exportingFormat, setExportingFormat] = useState<'json' | 'csv' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExport = async (format: 'json' | 'csv'): Promise<void> => {
    if (exportingFormat !== null) return;
    setExportingFormat(format);
    setExportError(null);
    try {
      const blob = await exportProgress(format);
      const url = URL.createObjectURL(blob);
      const today = new Date().toISOString().slice(0, 10);
      const link = document.createElement('a');
      link.href = url;
      link.download = `wortiq-a1-progress-${today}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setExportError(
        err instanceof ApiError
          ? err.status === 0
            ? 'Server is waking up or temporarily unreachable. Please wait a few seconds and try again.'
            : err.message
          : `Unable to export ${format.toUpperCase()} progress.`
      );
    } finally {
      setExportingFormat(null);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getStats(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setStats(data);
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setError(
            err instanceof ApiError
              ? err.status === 0
                ? 'Server is waking up or temporarily unreachable. Please wait a few seconds and try again.'
                : err.message
              : 'Unable to load progress stats.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [refreshKey, retryTick]);

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber),
    [chapters]
  );

  const masteryRatio = useMemo(() => {
    if (!stats || stats.totalWords <= 0) return 0;
    return Math.min(1, Math.max(0, stats.totalLearned / stats.totalWords));
  }, [stats]);

  const masteryPercent = masteryRatio * 100;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - masteryRatio);

  return (
    <div className="w-full py-2 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in-up">
        <div>
          <h1 className="font-sans text-3xl font-bold text-[#e2e2e2] tracking-tight">
            Progress Stats
          </h1>
          <p className="text-sm text-[#e5bcc4] mt-1">
            Netzwerk neu A1 mastery snapshot
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-2 self-start sm:self-auto">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleExport('json')}
              disabled={exportingFormat !== null}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full glass-surface text-xs font-semibold text-[#e2e2e2] hover:border-[#ffb1c3]/50 hover:text-[#ffb1c3] transition-colors disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  exportingFormat === 'json' ? 'animate-spin' : ''
                }`}
              >
                {exportingFormat === 'json' ? 'progress_activity' : 'download'}
              </span>
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExport('csv')}
              disabled={exportingFormat !== null}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full glass-surface text-xs font-semibold text-[#e2e2e2] hover:border-[#00dbe9]/50 hover:text-[#00dbe9] transition-colors disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  exportingFormat === 'csv' ? 'animate-spin' : ''
                }`}
              >
                {exportingFormat === 'csv' ? 'progress_activity' : 'download'}
              </span>
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={onPracticeYesterday}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full cta-primary text-sm font-semibold active:scale-95"
            >
              <span>Practice Yesterday&apos;s Words</span>
              <span className="material-symbols-outlined text-[18px]">
                arrow_forward
              </span>
            </button>
          </div>

          {exportError ? (
            <p role="alert" className="text-xs text-[#ffb4ab]">
              {exportError}
            </p>
          ) : null}
        </div>
      </div>

      {error ? (
        <section className="glass-surface rounded-3xl p-8 text-center border border-[#93000a]/60">
          <span className="material-symbols-outlined text-[#ffb4ab] text-4xl mb-2">
            error_outline
          </span>
          <h2 className="font-sans text-xl font-semibold text-[#e2e2e2]">
            Could not load stats
          </h2>
          <p className="text-sm text-[#ffb4ab] mt-1">{error}</p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full cta-primary text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            <span>Retry</span>
          </button>
        </section>
      ) : loading && !stats ? (
        <section
          aria-label="Loading stats"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4"
        >
          <div className="glass-surface rounded-3xl p-6 animate-pulse min-h-[144px] sm:col-span-2 md:col-span-2 xl:col-span-2 flex flex-col justify-between">
            <div className="h-4 w-28 rounded bg-[#2a2a2a]" />
            <div className="h-9 w-36 rounded-lg bg-[#2a2a2a]" />
            <div className="h-3 w-24 rounded bg-[#2a2a2a]" />
          </div>
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="glass-surface rounded-3xl p-5 animate-pulse min-h-[144px] flex flex-col justify-between"
            >
              <div className="h-4 w-20 rounded bg-[#2a2a2a]" />
              <div className="h-8 w-20 rounded-lg bg-[#2a2a2a]" />
              <div className="h-3 w-16 rounded bg-[#2a2a2a]" />
            </div>
          ))}
        </section>
      ) : stats ? (
        <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 animate-fade-in-up">
          <div className="glass-surface rounded-3xl p-6 sm:col-span-2 md:col-span-2 xl:col-span-2 flex items-center gap-5">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg
                className="w-full h-full -rotate-90"
                viewBox="0 0 80 80"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id="statsMasteryGradient"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#00dbe9" />
                    <stop offset="100%" stopColor="#ffb1c3" />
                  </linearGradient>
                </defs>
                <circle
                  cx="40"
                  cy="40"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#2a2a2a"
                  strokeWidth="7"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="url(#statsMasteryGradient)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500 ease-out"
                />
              </svg>
              <span className="absolute font-mono text-sm font-bold text-[#e2e2e2] tabular-nums">
                {masteryPercent.toFixed(1)}%
              </span>
            </div>

            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#e5bcc4]/80">
                Total Mastery
              </span>
              <span className="font-mono text-2xl font-bold text-[#e2e2e2] tabular-nums">
                {stats.totalLearned.toLocaleString()}{' '}
                <span className="text-[#e5bcc4]/65 font-normal text-base">
                  / {stats.totalWords.toLocaleString()}
                </span>
              </span>
              <span className="text-xs text-[#e5bcc4]/70 mt-0.5">
                Words learned across all chapters
              </span>
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#e5bcc4]/85">
                Accuracy
              </span>
              <span className="w-8 h-8 rounded-full bg-[#002f33]/90 border border-[#00a0aa]/50 text-[#00dbe9] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">
                  target
                </span>
              </span>
            </div>
            <div className="mt-3">
              <div className="font-mono text-[26px] leading-[34px] font-bold text-[#00dbe9] tracking-tight tabular-nums">
                {stats.accuracyPercent.toFixed(2)}%
              </div>
              <div className="font-mono text-[11px] text-[#e5bcc4]/75 mt-1 tabular-nums">
                {stats.correctAttempts.toLocaleString()} /{' '}
                {stats.totalAttempts.toLocaleString()} attempts
              </div>
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#e5bcc4]/85">
                Due Today
              </span>
              <span className="w-8 h-8 rounded-full bg-[#590026]/65 border border-[#ffb1c3]/40 text-[#ffb1c3] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">
                  event_repeat
                </span>
              </span>
            </div>
            <div className="mt-3">
              <div className="font-mono text-[30px] leading-[38px] font-bold text-[#e2e2e2] tracking-tight tabular-nums">
                {stats.dueToday.toLocaleString()}
              </div>
              <button
                type="button"
                onClick={onPracticeDue}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#00dbe9] hover:text-[#7ef3fa] mt-1 transition-colors"
              >
                <span>Review now →</span>
              </button>
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#e5bcc4]/85">
                Learned Today
              </span>
              <span className="w-8 h-8 rounded-full bg-[#002f33]/90 border border-[#00a0aa]/50 text-[#00dbe9] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">
                  today
                </span>
              </span>
            </div>
            <div className="mt-3">
              <div className="font-mono text-[30px] leading-[38px] font-bold text-[#e2e2e2] tracking-tight tabular-nums">
                {stats.learnedToday.toLocaleString()}
              </div>
              <div className="text-xs text-[#e5bcc4]/75 mt-1">Learned today</div>
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#e5bcc4]/85">
                Learned Yesterday
              </span>
              <span className="w-8 h-8 rounded-full bg-[#ffb1c3]/15 border border-[#ffb1c3]/35 text-[#ffb1c3] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">
                  history
                </span>
              </span>
            </div>
            <div className="mt-3">
              <div className="font-mono text-[30px] leading-[38px] font-bold text-[#e2e2e2] tracking-tight tabular-nums">
                {stats.learnedYesterdayCount.toLocaleString()}
              </div>
              <button
                type="button"
                onClick={onPracticeYesterday}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#ffb1c3] hover:text-[#ffd9e0] mt-1 transition-colors"
              >
                <span>Quiz now →</span>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      <section className="glass-surface rounded-3xl p-6 md:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <h2 className="font-sans text-2xl font-semibold text-[#e2e2e2]">
            Chapter Progress
          </h2>
          <div className="flex items-center gap-4 text-xs font-medium text-[#e5bcc4]/85">
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#00dbe9]" />
              <span>A1.1</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ffb1c3]" />
              <span>A1.2</span>
            </span>
          </div>
        </div>

        {sortedChapters.length === 0 ? (
          <p className="text-sm text-[#e5bcc4]/75">
            No chapter progress data available yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-4">
            {sortedChapters.map((ch) => {
              const isA11 = ch.sublevel === 'A1.1';
              const percent =
                ch.totalWords > 0
                  ? Math.min(100, (ch.learnedWords / ch.totalWords) * 100)
                  : 0;

              return (
                <div key={ch.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-[#e2e2e2] font-medium truncate">
                      <span
                        className={`mr-2 text-xs font-mono tabular-nums ${
                          isA11 ? 'text-[#00dbe9]/90' : 'text-[#ffb1c3]/90'
                        }`}
                      >
                        {formatChapterNumber(ch.chapterNumber)}
                      </span>
                      {ch.title}
                    </span>
                    <span className="font-mono text-xs font-medium text-[#e5bcc4]/80 tabular-nums shrink-0">
                      {ch.learnedWords} / {ch.totalWords}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#2a2a2a] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ease-out ${
                        isA11
                          ? percent > 0
                            ? 'bg-[#00dbe9] shadow-[0_0_12px_rgba(0,219,233,0.45)]'
                            : 'bg-[#00dbe9]'
                          : percent > 0
                            ? 'bg-[#ffb1c3] shadow-[0_0_12px_rgba(255,177,195,0.45)]'
                            : 'bg-[#ffb1c3]'
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
