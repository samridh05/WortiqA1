import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, deleteWord, getWords } from '../api/client';
import { AddWordModal } from '../components/AddWordModal';
import type { ChapterResponse, PartOfSpeech, VocabWordResponse } from '../types/api';
import { getLearnedReviewStatus } from '../utils/reviewStatus';

export interface WordBankPageProps {
  chapters: ChapterResponse[];
  onWordChanged?: () => void;
}

type StatusFilter = 'ALL' | 'LEARNED' | 'UNLEARNED';

const PAGE_SIZE = 25;

function getWordForms(word: VocabWordResponse): string {
  const plural = word.pluralForm?.trim();
  if (plural) return plural;
  const verbs = word.verbForms?.trim();
  if (verbs) return verbs;
  return '—';
}

function formatPartOfSpeech(pos: PartOfSpeech): string {
  return pos.charAt(0) + pos.slice(1).toLowerCase();
}

function getArticleColorClass(article: string): string {
  switch (article.trim().toLowerCase()) {
    case 'der':
      return 'text-[#00dbe9]/85';
    case 'die':
      return 'text-[#ffb1c3]/85';
    case 'das':
      return 'text-[#e2e2e2]/75';
    default:
      return 'text-[#e5bcc4]/80';
  }
}

export function WordBankPage({
  chapters,
  onWordChanged,
}: WordBankPageProps): JSX.Element {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [words, setWords] = useState<VocabWordResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [confirmDeleteWord, setConfirmDeleteWord] = useState<VocabWordResponse | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber),
    [chapters]
  );

  const fetchWords = useCallback(async (controller?: AbortController) => {
    const signal = controller?.signal;
    setLoading(true);
    setError(null);

    try {
      const data = await getWords({
        learned:
          statusFilter === 'ALL'
            ? undefined
            : statusFilter === 'LEARNED',
        signal,
      });
      if (!signal?.aborted) {
        setWords(data);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      if (!signal?.aborted) {
        setError(
          err instanceof ApiError ? err.message : 'Unable to load vocabulary words.'
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [statusFilter]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchWords(controller);
    return () => {
      controller.abort();
    };
  }, [fetchWords, reloadTick]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!confirmDeleteWord) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && deletingId === null) {
        setConfirmDeleteWord(null);
        setDeleteError(null);
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirmDeleteWord, deletingId]);

  const filteredWords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return words;

    return words.filter((w) => {
      return (
        w.germanWord.toLowerCase().includes(query) ||
        w.englishMeaning.toLowerCase().includes(query) ||
        (w.article?.toLowerCase().includes(query) ?? false) ||
        (w.pluralForm?.toLowerCase().includes(query) ?? false) ||
        (w.verbForms?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [words, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredWords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const startIndex = (safePage - 1) * PAGE_SIZE;
  const pageWords = useMemo(
    () => filteredWords.slice(startIndex, startIndex + PAGE_SIZE),
    [filteredWords, startIndex]
  );

  const rangeStart = filteredWords.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + PAGE_SIZE, filteredWords.length);

  const handleWordCreated = (created: VocabWordResponse) => {
    setToast(`Added "${created.germanWord}" to Chapter ${created.chapterNumber}.`);
    setReloadTick((t) => t + 1);
    onWordChanged?.();
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteWord || deletingId !== null) return;
    const target = confirmDeleteWord;
    setDeleteError(null);
    setDeletingId(target.id);

    try {
      await deleteWord(target.id);
      setWords((prev) => prev.filter((item) => item.id !== target.id));
      setConfirmDeleteWord(null);
      setToast(`Deleted "${target.germanWord}".`);
      onWordChanged?.();
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : 'Could not delete custom word. Please try again.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="w-full py-2 space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-baseline gap-3.5">
          <h1 className="font-sans text-3xl font-semibold text-[#e2e2e2] tracking-tight">
            Word Bank
          </h1>
          <span className="font-mono text-sm text-[#e5bcc4]/75 tabular-nums">
            {filteredWords.length.toLocaleString()}{' '}
            {filteredWords.length === 1 ? 'word' : 'words'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ffb1c3] text-[#521f2e] px-4 py-2 text-sm font-semibold hover:brightness-105 transition-[filter] duration-150 self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">add</span>
          <span>Add word</span>
        </button>
      </section>

      {toast ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-[#1c1b1b] border border-[#00a0aa]/45 px-4 py-2.5 text-sm text-[#00dbe9]"
        >
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{toast}</span>
        </div>
      ) : null}

      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#e5bcc4]/70 text-[18px] pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search German or English words..."
            aria-label="Search words"
            className="w-full pl-9 pr-9 py-2 rounded-lg bg-[#1c1b1b] border border-[#e2e2e2]/[0.1] text-sm text-[#e2e2e2] placeholder:text-[#e5bcc4]/55 focus:outline-none focus:border-[#ffb1c3] focus:ring-1 focus:ring-[#ffb1c3]/60 transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#e5bcc4]/65 hover:text-[#e2e2e2]"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          ) : null}
        </div>

        <div
          aria-label="Filter by status"
          className="inline-flex items-center p-1 rounded-lg bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] self-start md:self-auto"
          role="group"
        >
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'LEARNED', label: 'Learned' },
              { id: 'UNLEARNED', label: 'Unlearned' },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-[#2a2a2a] text-[#e2e2e2]'
                    : 'text-[#e5bcc4]/75 hover:text-[#e2e2e2]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] overflow-hidden">
        {error ? (
          <div className="p-10 text-center">
            <span className="material-symbols-outlined text-[#ffb4ab] text-4xl mb-2">
              error_outline
            </span>
            <p className="text-sm text-[#ffb4ab] mb-4">{error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#ffb1c3] text-[#521f2e] text-sm font-semibold hover:brightness-105"
            >
              <span className="material-symbols-outlined text-[18px]">refresh</span>
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e2e2e2]/[0.08]">
                  <th
                    scope="col"
                    className="py-3.5 pl-6 pr-4 text-xs font-medium text-[#e5bcc4]/75"
                  >
                    German word
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-4 text-xs font-medium text-[#e5bcc4]/75"
                  >
                    Forms
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-4 text-xs font-medium text-[#e5bcc4]/75"
                  >
                    Part of speech
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-4 text-xs font-medium text-[#e5bcc4]/75"
                  >
                    English
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-4 text-xs font-medium text-[#e5bcc4]/75"
                  >
                    Chapter
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-4 text-xs font-medium text-[#e5bcc4]/75"
                  >
                    Mastery
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 pl-4 pr-6 text-xs font-medium text-[#e5bcc4]/75"
                  >
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e2e2]/[0.05]">
                {loading ? (
                  Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={idx}>
                      <td className="py-4 pl-6 pr-4">
                        <div className="h-4 w-40 rounded bg-[#2a2a2a]" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-20 rounded bg-[#2a2a2a]" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-14 rounded bg-[#2a2a2a]" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-32 rounded bg-[#2a2a2a]" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-12 rounded bg-[#2a2a2a]" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-10 rounded bg-[#2a2a2a]" />
                      </td>
                      <td className="py-4 pl-4 pr-6">
                        <div className="h-4 w-16 rounded bg-[#2a2a2a]" />
                      </td>
                    </tr>
                  ))
                ) : pageWords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-6 text-center">
                      <span className="material-symbols-outlined text-[#e5bcc4]/55 text-4xl mb-2">
                        search_off
                      </span>
                      <p className="text-sm text-[#e5bcc4]/80">
                        No vocabulary words match your current filters.
                      </p>
                    </td>
                  </tr>
                ) : (
                  pageWords.map((word) => {
                    const article = word.article?.trim();
                    const reviewStatus = getLearnedReviewStatus(word);
                    return (
                      <tr
                        key={word.id}
                        className="hover:bg-[#201f1f]/80 transition-colors"
                      >
                        <td className="py-4 pl-6 pr-4 text-sm font-medium text-[#e2e2e2]">
                          <div className="inline-flex items-center gap-2 flex-wrap">
                            {article ? (
                              <span
                                className={`text-xs font-medium ${getArticleColorClass(article)}`}
                              >
                                {article}
                              </span>
                            ) : null}
                            <span>{word.germanWord}</span>
                            {word.isCustom ? (
                              <>
                                <span className="rounded bg-[#e2e2e2]/[0.06] text-[#e5bcc4]/80 text-[11px] font-medium px-1.5 py-0.5 leading-none">
                                  Custom
                                </span>
                                <button
                                  type="button"
                                  title="Delete custom word"
                                  aria-label={`Delete ${word.germanWord}`}
                                  onClick={() => {
                                    setDeleteError(null);
                                    setConfirmDeleteWord(word);
                                  }}
                                  className="text-[#e5bcc4]/55 hover:text-[#ffb4ab] p-0.5 rounded transition-colors"
                                >
                                  <span className="material-symbols-outlined text-[15px] leading-none">
                                    delete
                                  </span>
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-sm text-[#e5bcc4]/75">
                          {getWordForms(word)}
                        </td>
                        <td className="py-4 px-4 text-sm text-[#e5bcc4]/75">
                          {formatPartOfSpeech(word.partOfSpeech)}
                        </td>
                        <td className="py-4 px-4 text-sm text-[#e2e2e2]">
                          {word.englishMeaning}
                        </td>
                        <td className="py-4 px-4 font-mono text-[13px] text-[#e5bcc4]/75 tabular-nums whitespace-nowrap">
                          Ch. {word.chapterNumber}
                        </td>
                        <td className="py-4 px-4 font-mono text-[13px] text-[#e5bcc4]/75 tabular-nums whitespace-nowrap">
                          {word.correctCount} / {word.incorrectCount}
                        </td>
                        <td className="py-4 pl-4 pr-6 whitespace-nowrap">
                          {reviewStatus.isLearned ? (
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
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!error ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="font-mono text-xs text-[#e5bcc4]/75 tabular-nums">
            {filteredWords.length === 0
              ? 'Showing 0 words'
              : `Showing ${rangeStart.toLocaleString()}–${rangeEnd.toLocaleString()} of ${filteredWords.length.toLocaleString()} words`}
          </p>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#e5bcc4]/65 mr-1 tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg bg-[#1c1b1b] border border-[#e2e2e2]/[0.1] text-xs font-medium text-[#e5bcc4] hover:text-[#e2e2e2] hover:bg-[#2a2a2a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg bg-[#1c1b1b] border border-[#e2e2e2]/[0.1] text-xs font-medium text-[#e5bcc4] hover:text-[#e2e2e2] hover:bg-[#2a2a2a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {isAddOpen ? (
        <AddWordModal
          open={isAddOpen}
          chapters={sortedChapters}
          onClose={() => setIsAddOpen(false)}
          onCreated={handleWordCreated}
        />
      ) : null}

      {confirmDeleteWord ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0e0e0e]/80 backdrop-blur-md"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-word-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && deletingId === null) {
              setConfirmDeleteWord(null);
              setDeleteError(null);
            }
          }}
        >
          <div className="bg-[#1c1b1b] w-full max-w-sm rounded-2xl p-6 border border-[#e2e2e2]/[0.1] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.85)] space-y-5">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-[#93000a]/45 border border-[#ffb4ab]/35 text-[#ffb4ab] inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">
                  delete_forever
                </span>
              </span>
              <div className="min-w-0">
                <h2
                  id="delete-word-dialog-title"
                  className="font-sans text-lg font-bold text-[#e2e2e2]"
                >
                  Delete custom word?
                </h2>
                <p className="text-sm text-[#e5bcc4]/85 mt-1">
                  Remove{' '}
                  <span className="font-medium text-[#e2e2e2]">
                    {confirmDeleteWord.germanWord}
                  </span>{' '}
                  from Chapter {confirmDeleteWord.chapterNumber}? This cannot be
                  undone.
                </p>
              </div>
            </div>

            {deleteError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-[#93000a]/35 border border-[#ffb4ab]/35 px-3.5 py-2.5 text-xs text-[#ffb4ab]"
              >
                <span className="material-symbols-outlined text-[16px] mt-0.5 shrink-0">
                  error
                </span>
                <span>{deleteError}</span>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#524346]/35">
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => {
                  setConfirmDeleteWord(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#2a2a2a] text-[#e2e2e2] text-sm font-medium hover:bg-[#353534] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#93000a] border border-[#ffb4ab]/40 text-[#ffb4ab] hover:bg-[#a80f19] text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {deletingId !== null ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-[#ffb4ab]/30 border-t-[#ffb4ab] animate-spin" />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">
                      delete
                    </span>
                    <span>Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
