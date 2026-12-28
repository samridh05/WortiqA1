import { useEffect, useMemo, useState } from 'react';
import type { ChapterResponse } from '../types/api';

export interface ChaptersPageProps {
  chapters: ChapterResponse[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onRetry: () => void;
  onLearnChapter: (chapterNumber: number) => void;
}

function formatChapterNumber(num: number): string {
  return String(num).padStart(2, '0');
}

function calcPercent(learned: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((learned / total) * 100));
}

export function ChaptersPage({
  chapters,
  loading,
  error,
  onRefresh,
  onRetry,
  onLearnChapter,
}: ChaptersPageProps): JSX.Element {
  const [isRefreshingOnMount, setIsRefreshingOnMount] = useState(true);

  useEffect(() => {
    onRefresh();
    setIsRefreshingOnMount(false);
  }, [onRefresh]);

  const isLoading = loading || isRefreshingOnMount;

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber),
    [chapters]
  );

  const totalWordsSum = useMemo(
    () => sortedChapters.reduce((sum, ch) => sum + ch.totalWords, 0),
    [sortedChapters]
  );

  return (
    <div className="w-full pt-2 pb-4">
      <section className="mb-8">
        <h1 className="font-sans text-3xl font-semibold text-[#e2e2e2] tracking-tight">
          Chapters
        </h1>
        <p className="text-sm text-[#e5bcc4]/80 mt-1 tabular-nums">
          {sortedChapters.length} chapters · {totalWordsSum.toLocaleString()} words from Netzwerk neu A1
        </p>
      </section>

      {isLoading ? (
        <section
          aria-label="Loading chapters"
          aria-busy="true"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-6 flex flex-col justify-between min-h-[220px]"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="h-7 w-10 rounded-lg bg-[#2a2a2a]" />
                  <div className="h-5 w-12 rounded-[5px] bg-[#2a2a2a]" />
                </div>
                <div className="h-6 w-3/4 rounded-lg bg-[#2a2a2a] mb-2" />
                <div className="h-4 w-full rounded bg-[#2a2a2a]" />
              </div>
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="h-3.5 w-24 rounded bg-[#2a2a2a]" />
                  <div className="h-3.5 w-8 rounded bg-[#2a2a2a]" />
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#2a2a2a] mb-5" />
                <div className="h-9 w-full rounded-lg bg-[#2a2a2a]" />
              </div>
            </div>
          ))}
        </section>
      ) : error ? (
        <section className="glass-surface rounded-2xl p-8 text-center border border-[#93000a]/60">
          <span className="material-symbols-outlined text-[#ffb4ab] text-4xl mb-3">
            error_outline
          </span>
          <h2 className="font-sans text-xl font-semibold text-[#e2e2e2]">
            Could not load chapters
          </h2>
          <p className="text-sm text-[#ffb4ab] mt-1 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full cta-primary text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            <span>Retry</span>
          </button>
        </section>
      ) : sortedChapters.length === 0 ? (
        <section className="glass-surface rounded-2xl p-10 text-center">
          <span className="material-symbols-outlined text-[#e5bcc4] text-4xl mb-2">
            menu_book
          </span>
          <p className="text-sm text-[#e5bcc4]">
            No chapters available yet.
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedChapters.map((ch) => {
            const isA11 = ch.sublevel === 'A1.1';
            const percent = calcPercent(ch.learnedWords, ch.totalWords);

            return (
              <article
                key={ch.id}
                className={`rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-6 flex flex-col justify-between transition-colors duration-150 hover:bg-[#201f1f] ${
                  isA11
                    ? 'hover:border-[#00dbe9]/45'
                    : 'hover:border-[#ffb1c3]/45'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-mono text-xl font-semibold text-[#e2e2e2] tracking-tight tabular-nums">
                      {formatChapterNumber(ch.chapterNumber)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-[5px] text-[11px] font-medium font-mono tracking-wide border ${
                        isA11
                          ? 'bg-[#002f33]/80 text-[#00dbe9] border-[#00a0aa]/50'
                          : 'bg-[#ffb1c3]/10 text-[#ffb1c3] border-[#ffb1c3]/30'
                      }`}
                    >
                      {ch.sublevel}
                    </span>
                  </div>

                  <h2 className="font-sans text-lg font-semibold text-[#e2e2e2] mb-1.5 leading-snug">
                    {ch.title}
                  </h2>
                  {ch.topicSummary ? (
                    <p className="text-xs text-[#e5bcc4]/75 leading-relaxed">
                      {ch.topicSummary}
                    </p>
                  ) : null}
                </div>

                <div className="mt-6">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-[11px] font-medium text-[#e5bcc4]/80 tabular-nums">
                      {ch.learnedWords} / {ch.totalWords} learned
                    </span>
                    <span
                      className={`font-mono text-[11px] font-medium tabular-nums ${
                        percent === 0
                          ? 'text-[#e5bcc4]/60'
                          : isA11
                            ? 'text-[#00dbe9]'
                            : 'text-[#ffb1c3]'
                      }`}
                    >
                      {percent}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-[#2a2a2a] overflow-hidden mb-5">
                    <div
                      className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                        isA11 ? 'bg-[#00dbe9]' : 'bg-[#ffb1c3]'
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => onLearnChapter(ch.chapterNumber)}
                    className="w-full text-center py-2 px-4 rounded-lg bg-[#ffb1c3]/15 text-[#ffb1c3] border border-[#ffb1c3]/30 text-xs font-semibold hover:bg-[#ffb1c3] hover:text-[#521f2e] transition-colors duration-150"
                  >
                    Learn Chapter {ch.chapterNumber}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
