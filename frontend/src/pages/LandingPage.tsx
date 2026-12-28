import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  CURRICULUM_CHAPTERS,
  type CurriculumChapterPreview,
  type CurriculumSampleWord,
} from '../data/curriculumPreview';
import { useAuth } from '../context/AuthContext';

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

function getSampleArticleClasses(article: CurriculumSampleWord['article']): string {
  switch (article) {
    case 'der':
      return 'bg-[#002f33] text-[#00dbe9] border-[#00a0aa]/50';
    case 'die':
      return 'bg-[#590026]/80 text-[#ffb1c3] border-[#ff4b89]/45';
    case 'das':
      return 'bg-[#2a2a2a] text-[#e5e2e1] border-[#e2e2e2]/15';
    default:
      return 'bg-[#1b1b1b] text-[#9e8c8f] border-[#e2e2e2]/[0.08]';
  }
}

function formatSampleForms(sample: CurriculumSampleWord): string {
  if (sample.pluralForm && sample.pluralForm.trim().length > 0) {
    return sample.pluralForm;
  }
  if (sample.verbForms && sample.verbForms.trim().length > 0) {
    return sample.verbForms;
  }
  return sample.partOfSpeech.toLowerCase();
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
  const [activeChapterNum, setActiveChapterNum] = useState<number>(1);

  const activeChapter = useMemo(
    () =>
      CURRICULUM_CHAPTERS.find((c) => c.chapterNumber === activeChapterNum) ??
      CURRICULUM_CHAPTERS[0],
    [activeChapterNum]
  );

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

  const totalNouns =
    activeChapter.derCount + activeChapter.dieCount + activeChapter.dasCount;
  const derPct = totalNouns > 0 ? (activeChapter.derCount / totalNouns) * 100 : 0;
  const diePct = totalNouns > 0 ? (activeChapter.dieCount / totalNouns) * 100 : 0;
  const dasPct = totalNouns > 0 ? (activeChapter.dasCount / totalNouns) * 100 : 0;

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

            {/* Right Column (7 cols): Interactive A1 Curriculum & Word Explorer */}
            <div className="lg:col-span-7">
              <div className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] overflow-hidden">
                {/* Chapter Selector Bar */}
                <div className="px-5 py-3.5 border-b border-[#e2e2e2]/[0.08] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[12px] font-medium text-[#d6c2c5] shrink-0">
                    A1 Curriculum &amp; Word Explorer
                  </span>
                  <div
                    role="tablist"
                    aria-label="Preview chapter words"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {CURRICULUM_CHAPTERS.map((ch) => {
                      const isActive = ch.chapterNumber === activeChapter.chapterNumber;
                      return (
                        <button
                          key={ch.chapterNumber}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setActiveChapterNum(ch.chapterNumber)}
                          className={`px-2 py-1 rounded-md text-[12px] font-medium tabular-nums transition-colors duration-150 ${
                            isActive
                              ? 'bg-[#2a2a2a] text-[#e2e2e2] border border-[#e2e2e2]/15'
                              : 'text-[#9e8c8f] hover:text-[#e2e2e2] hover:bg-[#e2e2e2]/[0.04] border border-transparent'
                          }`}
                        >
                          {String(ch.chapterNumber).padStart(2, '0')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Chapter Telemetry & Noun Gender Breakdown */}
                <div className="p-5 sm:p-6 border-b border-[#e2e2e2]/[0.08]">
                  <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="text-[12px] font-medium text-[#ffb1c3] tabular-nums shrink-0">
                        {activeChapter.sublevel}
                      </span>
                      <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#e2e2e2] truncate">
                        Ch. {String(activeChapter.chapterNumber).padStart(2, '0')} ·{' '}
                        {activeChapter.title}
                      </h2>
                    </div>
                    <div className="flex items-baseline gap-3 text-[13px] tabular-nums shrink-0">
                      <span className="text-[#e2e2e2] font-medium">
                        {activeChapter.totalWords} words
                      </span>
                      <span className="text-[#9e8c8f]">
                        {activeChapter.verbCount} verbs
                      </span>
                    </div>
                  </div>

                  {/* Gender Proportion Bar */}
                  <div className="w-full h-1.5 rounded-full bg-[#2a2a2a] overflow-hidden flex gap-0.5 mb-3">
                    <div
                      className="h-full bg-[#00a0aa] transition-[width] duration-200 ease-out"
                      style={{ width: `${derPct}%` }}
                    />
                    <div
                      className="h-full bg-[#ff4b89] transition-[width] duration-200 ease-out"
                      style={{ width: `${diePct}%` }}
                    />
                    <div
                      className="h-full bg-[#9e8c8f] transition-[width] duration-200 ease-out"
                      style={{ width: `${dasPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-[12px] tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#00a0aa]" />
                      <span className="text-[#00dbe9] font-medium">der</span>
                      <span className="text-[#9e8c8f]">{activeChapter.derCount}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#ff4b89]" />
                      <span className="text-[#ffb1c3] font-medium">die</span>
                      <span className="text-[#9e8c8f]">{activeChapter.dieCount}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#9e8c8f]" />
                      <span className="text-[#e5e2e1] font-medium">das</span>
                      <span className="text-[#9e8c8f]">{activeChapter.dasCount}</span>
                    </div>
                  </div>
                </div>

                {/* 4-Row Authentic Word Sample Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#e2e2e2]/[0.08] text-[12px] text-[#9e8c8f]">
                        <th className="py-2.5 pl-5 sm:pl-6 pr-3 font-medium w-20">
                          Article
                        </th>
                        <th className="py-2.5 px-3 font-medium">Word</th>
                        <th className="py-2.5 px-3 font-medium hidden sm:table-cell">
                          Forms
                        </th>
                        <th className="py-2.5 pl-3 pr-5 sm:pr-6 font-medium text-right">
                          English
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e2e2e2]/[0.08] text-[14px]">
                      {activeChapter.samples.map((sample) => (
                        <tr
                          key={`${activeChapter.chapterNumber}-${sample.germanWord}`}
                          className="hover:bg-[#e2e2e2]/[0.02] transition-colors duration-150"
                        >
                          <td className="py-3 pl-5 sm:pl-6 pr-3 whitespace-nowrap">
                            {sample.article ? (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[12px] font-medium ${getSampleArticleClasses(sample.article)}`}
                              >
                                {sample.article}
                              </span>
                            ) : (
                              <span className="text-[12px] text-[#9e8c8f]">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-medium text-[#e2e2e2] whitespace-nowrap">
                            {sample.germanWord}
                          </td>
                          <td className="py-3 px-3 text-[13px] text-[#9e8c8f] hidden sm:table-cell whitespace-nowrap">
                            {formatSampleForms(sample)}
                          </td>
                          <td className="py-3 pl-3 pr-5 sm:pr-6 text-[13px] text-[#d6c2c5] text-right">
                            {sample.englishMeaning}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
