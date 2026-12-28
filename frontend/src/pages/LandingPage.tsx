import { useMemo } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { SkeletonShell } from '../components/SkeletonShell';
import {
  CURRICULUM_CHAPTERS,
  type CurriculumChapterPreview,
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
    return <SkeletonShell />;
  }

  if (user) {
    return <Navigate to="/learn" replace />;
  }

  return (
    <div className="min-h-screen bg-[#131313] text-[#e2e2e2] relative flex flex-col overflow-x-clip pt-16">
      <div className="ambient-glow" />
      <header className="fixed top-0 left-0 right-0 z-50 h-16 border-b border-[#e2e2e2]/[0.08] bg-[#131313]">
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

      <main className="relative z-10 flex-1">
        {/* Clean Left-Aligned Hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-14 lg:pt-20 lg:pb-16">
          <div className="max-w-2xl flex flex-col items-start">
            <h1 className="text-4xl sm:text-[44px] leading-[1.12] font-semibold tracking-[-0.025em] text-[#e2e2e2]">
              German A1 vocabulary, straight from Netzwerk neu A1.
            </h1>
            <p className="mt-5 text-[16px] leading-[24px] text-[#d6c2c5] max-w-[520px]">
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

      <footer className="relative z-10 border-t border-[#e2e2e2]/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-[12px] text-[#9e8c8f]">
          WortiqA1 · Vocabulary from Netzwerk neu A1
        </div>
      </footer>
    </div>
  );
}
