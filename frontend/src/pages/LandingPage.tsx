import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  CURRICULUM_CHAPTERS,
  type CurriculumChapterPreview,
} from '../data/curriculumPreview';
import { useAuth } from '../context/AuthContext';

type PreviewTab = 'split' | 'learn' | 'practice';
type ArticleOption = 'der' | 'die' | 'das';

const PREVIEW_LEARN_WORD = {
  chapterNumber: 12,
  chapterTitle: 'Ab in den Urlaub!',
  sublevel: 'A1.2',
  partOfSpeech: 'Noun',
  article: 'der' as const,
  germanWord: 'Reiseführer',
  pluralForm: '-',
  englishMeaning: 'travel guide',
  exampleDe: 'Liest du den Reiseführer über Basel?',
  exampleEn: 'Are you reading the Basel travel guide?',
  reviewMeta: 'Learned · Review tomorrow',
};

const PREVIEW_PRACTICE_QUESTION = {
  chapterNumber: 3,
  prompt: 'Tisch',
  englishMeaning: 'table',
  pluralForm: '-e',
  correctArticle: 'der' as ArticleOption,
  options: ['der', 'die', 'das'] as const,
};

const WORKFLOW_STEPS: ReadonlyArray<{
  step: string;
  title: string;
  description: string;
}> = [
  {
    step: '01',
    title: 'Daily study',
    description:
      'Focused sessions scoped by chapter, part of speech, or article gender.',
  },
  {
    step: '02',
    title: 'Spaced repetition',
    description:
      'Smart scheduling surfaces due words right before they fade from recall.',
  },
];

function BrandMark() {
  return (
    <>
      <img
        src="/wortiq-logo.png"
        alt="WortiqA1"
        className="w-7 h-7 rounded-lg object-cover border border-white/10 shrink-0"
      />
      <span className="text-[16px] leading-none font-semibold tracking-tight text-[#e2e2e2] group-hover:text-white transition-colors duration-150">
        WortiqA1
      </span>
    </>
  );
}

function getPreviewArticleClasses(article: ArticleOption): string {
  switch (article) {
    case 'der':
      return 'bg-[#002f33] text-[#00dbe9] border-[#00a0aa]/50';
    case 'die':
      return 'bg-[#590026]/80 text-[#ffb1c3] border-[#ff4b89]/45';
    case 'das':
      return 'bg-[#2a2a2a] text-[#e5e2e1] border-[#e2e2e2]/15';
  }
}

function ChapterList({
  label,
  totalLabel,
  chapters,
}: {
  label: string;
  totalLabel: string;
  chapters: ReadonlyArray<CurriculumChapterPreview>;
}) {
  return (
    <div>
      <div className="flex items-center justify-between pb-3 border-b border-[#e2e2e2]/[0.08]">
        <span className="text-[13px] font-medium text-[#d6c2c5] tabular-nums">
          {label}
        </span>
        <span className="text-[12px] text-[#9e8c8f] tabular-nums">
          {totalLabel}
        </span>
      </div>
      <ul className="divide-y divide-[#e2e2e2]/[0.08]">
        {chapters.map((chapter) => (
          <li
            key={chapter.chapterNumber}
            className="py-3 px-1.5 -mx-1.5 rounded-md flex items-center justify-between hover:bg-[#e2e2e2]/[0.03] transition-colors duration-150"
          >
            <div className="flex items-baseline gap-3.5 min-w-0">
              <span className="text-[12px] text-[#9e8c8f] tabular-nums w-5 shrink-0">
                {String(chapter.chapterNumber).padStart(2, '0')}
              </span>
              <span className="text-[14px] leading-[20px] text-[#e2e2e2] truncate">
                {chapter.title}
              </span>
            </div>
            <span className="text-[12px] text-[#9e8c8f] tabular-nums shrink-0 ml-3">
              {chapter.totalWords} words
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LandingPage(): JSX.Element {
  const { user, loading } = useAuth();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('split');
  const [selectedArticle, setSelectedArticle] = useState<ArticleOption | null>(null);

  const a11Chapters = useMemo(
    () => CURRICULUM_CHAPTERS.filter((c) => c.sublevel === 'A1.1'),
    []
  );
  const a12Chapters = useMemo(
    () => CURRICULUM_CHAPTERS.filter((c) => c.sublevel === 'A1.2'),
    []
  );

  const a11TotalWords = useMemo(
    () => a11Chapters.reduce((acc, ch) => acc + ch.totalWords, 0),
    [a11Chapters]
  );
  const a12TotalWords = useMemo(
    () => a12Chapters.reduce((acc, ch) => acc + ch.totalWords, 0),
    [a12Chapters]
  );
  const totalWords = a11TotalWords + a12TotalWords;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#131313] text-[#e2e2e2] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-2.5 group">
            <BrandMark />
          </div>
          <div className="w-7 h-7 rounded-full border-2 border-[#5c3f45]/50 border-t-[#ffb1c3] animate-spin" />
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/learn" replace />;
  }

  const practiceAnswered = selectedArticle !== null;
  const practiceCorrectCount =
    selectedArticle === PREVIEW_PRACTICE_QUESTION.correctArticle ? 4 : 3;
  const practiceProgressPct = practiceAnswered ? 100 : 75;

  const showLearnPanel = previewTab === 'split' || previewTab === 'learn';
  const showPracticePanel = previewTab === 'split' || previewTab === 'practice';

  return (
    <div className="min-h-screen bg-[#131313] text-[#e2e2e2] flex flex-col overflow-x-clip">
      <header className="sticky top-0 z-50 h-16 border-b border-[#e2e2e2]/[0.08] bg-[#131313]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group focus:outline-none">
            <BrandMark />
          </Link>

          <div className="flex items-center gap-6">
            <Link
              to="/login"
              className="text-[14px] leading-none font-medium text-[#d6c2c5] hover:text-[#e2e2e2] transition-colors duration-150 whitespace-nowrap"
            >
              Sign in
            </Link>
            <Link
              to="/login?mode=register"
              className="bg-[#ffb1c3] text-[#521f2e] rounded-lg px-4 py-2 text-[14px] leading-none font-semibold hover:brightness-105 transition-[filter] duration-150 whitespace-nowrap"
            >
              Start studying
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Asymmetric Split Hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-start">
            {/* Left Copy Column (5 cols) */}
            <div className="lg:col-span-5 pt-2 flex flex-col items-start">
              <h1 className="text-4xl sm:text-[44px] leading-[1.12] font-semibold tracking-[-0.025em] text-[#e2e2e2]">
                German A1 vocabulary, straight from Netzwerk neu A1.
              </h1>
              <p className="mt-5 text-[16px] leading-[24px] text-[#d6c2c5] max-w-[460px]">
                Master{' '}
                <span className="tabular-nums font-medium text-[#e2e2e2]">
                  {totalWords.toLocaleString()}
                </span>{' '}
                words across{' '}
                <span className="tabular-nums font-medium text-[#e2e2e2]">12</span>{' '}
                chapters with targeted article drills and spaced repetition.
              </p>
              <div className="mt-8 flex items-center gap-6">
                <Link
                  to="/login?mode=register"
                  className="bg-[#ffb1c3] text-[#521f2e] rounded-lg px-5 py-2.5 text-[14px] font-semibold hover:brightness-105 transition-[filter] duration-150 whitespace-nowrap"
                >
                  Start studying
                </Link>
                <Link
                  to="/login"
                  className="text-[14px] font-medium text-[#d6c2c5] hover:text-[#e2e2e2] transition-colors duration-150 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Sign in</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>

            {/* Right Column (7 cols): Clean Product App Preview Mockup */}
            <div className="lg:col-span-7">
              <div className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] overflow-hidden">
                {/* Quiet Top Window Chrome Bar */}
                <div className="px-4 py-3 border-b border-[#e2e2e2]/[0.08] bg-[#161616] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#e2e2e2]/15" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#e2e2e2]/15" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#e2e2e2]/15" />
                    </div>
                    <span className="text-[12px] font-medium text-[#9e8d91] truncate">
                      WortiqA1 · Learn &amp; SM-2 Practice
                    </span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Preview workspace view"
                    className="flex items-center gap-1"
                  >
                    {(
                      [
                        { id: 'split', label: 'Split' },
                        { id: 'learn', label: 'Learn' },
                        { id: 'practice', label: 'Practice' },
                      ] as const
                    ).map((tab) => {
                      const isActive = previewTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setPreviewTab(tab.id)}
                          className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors duration-150 ${
                            isActive
                              ? 'bg-[#2a2a2a] text-[#e2e2e2] border border-[#e2e2e2]/15'
                              : 'text-[#9e8d91] hover:text-[#e2e2e2] hover:bg-[#e2e2e2]/[0.04] border border-transparent'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Workspace Preview Panels */}
                <div
                  className={
                    previewTab === 'split'
                      ? 'grid grid-cols-1 md:grid-cols-12'
                      : 'grid grid-cols-1'
                  }
                >
                  {/* Learn View Preview */}
                  {showLearnPanel && (
                    <div
                      className={
                        previewTab === 'split'
                          ? 'md:col-span-7 p-5 sm:p-6 flex flex-col justify-between'
                          : 'p-6 sm:p-7 flex flex-col justify-between'
                      }
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[12px] text-[#9e8d91]">
                          <span className="tabular-nums truncate">
                            Ch. {String(PREVIEW_LEARN_WORD.chapterNumber).padStart(2, '0')} ·{' '}
                            {PREVIEW_LEARN_WORD.chapterTitle}
                          </span>
                          <span className="shrink-0">
                            {PREVIEW_LEARN_WORD.partOfSpeech}
                          </span>
                        </div>

                        <div className="mt-4">
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[12px] font-medium ${getPreviewArticleClasses(
                                PREVIEW_LEARN_WORD.article
                              )}`}
                            >
                              {PREVIEW_LEARN_WORD.article}
                            </span>
                            <h2 className="text-[26px] sm:text-[28px] leading-[1.18] font-semibold tracking-[-0.02em] text-[#e2e2e2]">
                              {PREVIEW_LEARN_WORD.germanWord}
                            </h2>
                            <span className="text-[12px] text-[#9e8d91] tabular-nums">
                              pl. {PREVIEW_LEARN_WORD.pluralForm}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[15px] leading-[22px] text-[#d6c2c5]">
                            {PREVIEW_LEARN_WORD.englishMeaning}
                          </p>
                        </div>

                        <div className="mt-4 rounded-lg bg-[#161616] border border-[#e2e2e2]/[0.07] px-3.5 py-3">
                          <p className="text-[13px] leading-[19px] text-[#e2e2e2]">
                            {PREVIEW_LEARN_WORD.exampleDe}
                          </p>
                          <p className="mt-1 text-[12px] leading-[17px] text-[#9e8d91]">
                            {PREVIEW_LEARN_WORD.exampleEn}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 pt-3.5 border-t border-[#e2e2e2]/[0.06] flex items-center justify-between gap-2">
                        <span className="text-[12px] leading-[16px] text-[#9e8d91] tabular-nums">
                          {PREVIEW_LEARN_WORD.reviewMeta}
                        </span>
                        <span className="text-[12px] leading-[16px] text-[#9e8d91] tabular-nums">
                          {PREVIEW_LEARN_WORD.sublevel}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* SM-2 Practice Queue Preview */}
                  {showPracticePanel && (
                    <div
                      className={
                        previewTab === 'split'
                          ? 'md:col-span-5 p-5 sm:p-6 border-t md:border-t-0 md:border-l border-[#e2e2e2]/[0.08] bg-[#181818]/60 flex flex-col justify-between'
                          : 'p-6 sm:p-7 bg-[#181818]/60 flex flex-col justify-between'
                      }
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
                          <span className="text-[#9e8d91] truncate">
                            Practice · <span className="text-[#ffb1c3]">Due today</span> ·{' '}
                            {practiceCorrectCount} / 4 correct
                          </span>
                          {practiceAnswered && (
                            <button
                              type="button"
                              onClick={() => setSelectedArticle(null)}
                              className="text-[12px] text-[#9e8d91] hover:text-[#e2e2e2] transition-colors duration-150 shrink-0"
                            >
                              Reset
                            </button>
                          )}
                        </div>

                        <div
                          className="mt-2.5 h-1 w-full rounded-full bg-[#2a2a2a] overflow-hidden"
                          role="progressbar"
                          aria-valuenow={practiceProgressPct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label="Practice session progress"
                        >
                          <div
                            className="h-full bg-[#ffb1c3] transition-[width] duration-150 ease-out"
                            style={{ width: `${practiceProgressPct}%` }}
                          />
                        </div>

                        <div className="mt-5">
                          <div className="text-[12px] text-[#9e8d91]">
                            Select the article
                          </div>
                          <div className="mt-1 flex items-baseline justify-between gap-2">
                            <span className="text-[24px] leading-tight font-semibold tracking-[-0.02em] text-[#e2e2e2]">
                              {PREVIEW_PRACTICE_QUESTION.prompt}
                            </span>
                            <span className="text-[12px] text-[#9e8d91] tabular-nums shrink-0">
                              Ch. {String(PREVIEW_PRACTICE_QUESTION.chapterNumber).padStart(2, '0')}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[12px] text-[#9e8d91]">
                            {PREVIEW_PRACTICE_QUESTION.englishMeaning} · pl.{' '}
                            {PREVIEW_PRACTICE_QUESTION.pluralForm}
                          </div>
                        </div>

                        <div
                          className="mt-4 space-y-2"
                          role="group"
                          aria-label="Article choices for Tisch"
                        >
                          {PREVIEW_PRACTICE_QUESTION.options.map((option, idx) => {
                            const isSelected = selectedArticle === option;
                            const isCorrectOption =
                              option === PREVIEW_PRACTICE_QUESTION.correctArticle;

                            let rowClasses =
                              'bg-[#161616] border-[#e2e2e2]/[0.08] text-[#e2e2e2] hover:border-[#e2e2e2]/20';
                            let statusLabel: string | null = null;

                            if (practiceAnswered) {
                              if (isCorrectOption) {
                                rowClasses =
                                  'bg-[#002f33]/75 border-[#00a0aa]/70 text-[#00dbe9]';
                                statusLabel = isSelected ? 'Correct · +1d' : 'Answer';
                              } else if (isSelected) {
                                rowClasses =
                                  'bg-[#93000a]/25 border-[#ffb4ab]/45 text-[#ffb4ab]';
                                statusLabel = 'Review';
                              } else {
                                rowClasses =
                                  'bg-[#161616]/60 border-[#e2e2e2]/[0.05] text-[#9e8d91]';
                              }
                            }

                            return (
                              <button
                                key={option}
                                type="button"
                                onClick={() => setSelectedArticle(option)}
                                aria-pressed={isSelected}
                                className={`w-full px-3 py-2 rounded-lg border text-left flex items-center justify-between text-[13px] transition-colors duration-150 ${rowClasses}`}
                              >
                                <span className="flex items-center gap-2.5">
                                  <span className="text-[12px] text-[#9e8d91] tabular-nums w-3">
                                    {idx + 1}
                                  </span>
                                  <span className="font-medium">{option}</span>
                                </span>
                                {statusLabel && (
                                  <span className="text-[11px] font-medium tabular-nums">
                                    {statusLabel}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Below Hero: Workflow + Course Curriculum */}
        <section className="border-t border-[#e2e2e2]/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-14 border-b border-[#e2e2e2]/[0.08]">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step}>
                  <div className="text-[12px] font-medium text-[#ffb1c3] tabular-nums">
                    {item.step}
                  </div>
                  <h2 className="mt-2 text-[20px] leading-[28px] font-semibold text-[#e2e2e2]">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-[14px] leading-[20px] text-[#9e8c8f]">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-12">
              <div className="flex items-baseline justify-between gap-4 mb-8">
                <h2 className="text-[20px] leading-[28px] font-semibold text-[#e2e2e2]">
                  Course Curriculum
                </h2>
                <span className="text-[12px] text-[#9e8c8f] tabular-nums whitespace-nowrap">
                  {totalWords.toLocaleString()} words total
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-12">
                <ChapterList
                  label="A1.1 · Chapters 01–06"
                  totalLabel={`${a11TotalWords.toLocaleString()} words`}
                  chapters={a11Chapters}
                />
                <ChapterList
                  label="A1.2 · Chapters 07–12"
                  totalLabel={`${a12TotalWords.toLocaleString()} words`}
                  chapters={a12Chapters}
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e2e2e2]/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-[12px] text-[#9e8c8f]">
          WortiqA1 · Vocabulary from Netzwerk neu A1
        </div>
      </footer>
    </div>
  );
}
