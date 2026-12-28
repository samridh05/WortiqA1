import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

type ArticleOption = 'der' | 'die' | 'das';

interface ChapterEntry {
  number: string;
  title: string;
  words: number;
}

const A1_1_CHAPTERS: ReadonlyArray<ChapterEntry> = [
  { number: '01', title: 'Guten Tag!', words: 197 },
  { number: '02', title: 'Freunde, Kollegen und ich', words: 244 },
  { number: '03', title: 'In Hamburg', words: 156 },
  { number: '04', title: 'Guten Appetit!', words: 196 },
  { number: '05', title: 'Alltag und Familie', words: 151 },
  { number: '06', title: 'Zeit mit Freunden', words: 144 },
];

const A1_2_CHAPTERS: ReadonlyArray<ChapterEntry> = [
  { number: '07', title: 'Arbeitsalltag', words: 139 },
  { number: '08', title: 'Fit und gesund', words: 167 },
  { number: '09', title: 'Meine Wohnung', words: 137 },
  { number: '10', title: 'Studium und Beruf', words: 112 },
  { number: '11', title: 'Die Jacke gefällt mir!', words: 161 },
  { number: '12', title: 'Ab in den Urlaub!', words: 152 },
];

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

const LANDING_GLOW_STYLE = {
  backgroundImage:
    'radial-gradient(circle at 15% 15%, rgba(255, 177, 195, 0.08) 0%, transparent 45%), radial-gradient(circle at 85% 25%, rgba(0, 219, 233, 0.07) 0%, transparent 45%)',
  backgroundAttachment: 'fixed',
} as const;

const ARTICLE_OPTIONS: ReadonlyArray<ArticleOption> = ['der', 'die', 'das'];
const CORRECT_PREVIEW_ARTICLE: ArticleOption = 'der';

function BrandMark() {
  return (
    <>
      <img
        src="/wortiq-logo.png"
        alt="WortiqA1"
        className="w-7 h-7 rounded-lg object-cover border border-white/10 shrink-0 transition-transform duration-150 group-hover:scale-[1.03]"
      />
      <span className="font-sans text-[16px] leading-none font-semibold tracking-tight text-[#e2e2e2] group-hover:text-white transition-colors duration-150">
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
  chapters: ReadonlyArray<ChapterEntry>;
}) {
  return (
    <div>
      <div className="flex items-center justify-between pb-3 border-b border-[#e2e2e2]/[0.08]">
        <span className="font-mono text-[12px] text-[#d6c2c5] tracking-wider uppercase">
          {label}
        </span>
        <span className="font-mono text-[12px] text-[#9e8c8f] tabular-nums">
          {totalLabel}
        </span>
      </div>
      <ul className="divide-y divide-[#e2e2e2]/[0.08]">
        {chapters.map((chapter) => (
          <li
            key={chapter.number}
            className="py-3 px-1.5 -mx-1.5 rounded-md flex items-center justify-between group hover:bg-[#e2e2e2]/[0.02] transition-colors duration-150"
          >
            <div className="flex items-baseline gap-3.5">
              <span className="font-mono text-[12px] text-[#9e8c8f] tabular-nums w-5">
                {chapter.number}
              </span>
              <span className="text-[14px] leading-[20px] text-[#e2e2e2] group-hover:text-[#ffb1c3] transition-colors duration-150">
                {chapter.title}
              </span>
            </div>
            <span className="font-mono text-[12px] text-[#9e8c8f] tabular-nums">
              {chapter.words}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LandingPage(): JSX.Element {
  const { user, loading } = useAuth();
  const [selectedArticle, setSelectedArticle] =
    useState<ArticleOption>('der');

  if (loading) {
    return (
      <div
        className="min-h-screen bg-[#131313] text-[#e2e2e2] flex items-center justify-center"
        style={LANDING_GLOW_STYLE}
      >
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

  return (
    <div
      className="min-h-screen bg-[#131313] text-[#e2e2e2] flex flex-col overflow-x-clip"
      style={LANDING_GLOW_STYLE}
    >
      {/* Top bar matching Stitch landing_v2 */}
      <header className="sticky top-0 z-50 h-16 border-b border-[#e2e2e2]/[0.08] bg-[#131313]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-2.5 group focus:outline-none"
          >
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
              className="bg-[#ffb1c3] text-[#521f2e] rounded-lg px-4 py-2 text-[14px] leading-none font-medium hover:opacity-90 active:scale-[0.98] transition-all duration-150 whitespace-nowrap"
            >
              Start studying
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Asymmetric split hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            <div className="lg:col-span-7 flex flex-col items-start animate-fade-in-up">
              <h1 className="font-sans text-4xl sm:text-[44px] leading-[1.12] font-semibold tracking-[-0.025em] text-[#e2e2e2] max-w-[580px]">
                German A1 vocabulary, straight from Netzwerk neu A1.
              </h1>
              <p className="mt-5 text-[16px] leading-[24px] text-[#d6c2c5] max-w-[520px]">
                1,956 words across 12 chapters, article drills, and personalized
                spaced repetition for individual study.
              </p>
              <div className="mt-8 flex items-center gap-6">
                <Link
                  to="/login?mode=register"
                  className="bg-[#ffb1c3] text-[#521f2e] rounded-lg px-5 py-2.5 text-[14px] font-medium hover:opacity-90 active:scale-[0.98] transition-all duration-150 whitespace-nowrap"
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

            <div
              className="lg:col-span-5 animate-fade-in-up"
              style={{ animationDelay: '80ms' }}
            >
              <div className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] hover:border-[rgba(226,226,226,0.16)] transition-colors duration-200 p-6">
                <div className="font-mono text-[12px] leading-4 text-[#9e8c8f] tracking-wide">
                  Chapter 1 · Guten Tag! · Noun
                </div>

                <div className="mt-5">
                  <div className="font-sans text-[30px] leading-[36px] tracking-[-0.015em] font-semibold text-[#e2e2e2]">
                    der Reiseführer
                  </div>
                  <div className="mt-1.5 text-[16px] leading-[24px] text-[#d6c2c5]">
                    travel guide (m)
                  </div>
                </div>

                <div className="my-6 border-t border-[#e2e2e2]/[0.08]" />

                <div>
                  <p className="text-[14px] leading-[20px] text-[#e2e2e2]">
                    Ich arbeite als Reiseführer.
                  </p>
                  <p className="mt-1 text-[14px] leading-[20px] text-[#9e8c8f]">
                    I work as a travel guide.
                  </p>
                </div>

                <div
                  aria-label="Select grammatical article"
                  role="group"
                  className="mt-6 flex items-center gap-2"
                >
                  {ARTICLE_OPTIONS.map((article) => {
                    const isSelected = selectedArticle === article;
                    const isCorrect = article === CORRECT_PREVIEW_ARTICLE;

                    let chipClass =
                      'border-[#e2e2e2]/[0.08] bg-[#201f1f] text-[#d6c2c5] hover:text-[#e2e2e2] hover:border-[#e2e2e2]/[0.16]';

                    if (isSelected && isCorrect) {
                      chipClass =
                        'border-[#ffb1c3] bg-[#ffb1c3]/15 text-[#ffb1c3] font-medium';
                    } else if (isSelected && !isCorrect) {
                      chipClass =
                        'border-[#ffb4ab]/60 bg-[#ffb4ab]/10 text-[#ffb4ab] font-medium';
                    }

                    return (
                      <button
                        key={article}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedArticle(article)}
                        className={`font-mono text-[13px] px-3.5 py-1.5 rounded-lg border transition-colors duration-150 ${chipClass}`}
                      >
                        {article}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Below hero: Workflow row + Course Curriculum */}
        <section className="border-t border-[#e2e2e2]/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-16 border-b border-[#e2e2e2]/[0.08]">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step}>
                  <div className="font-mono text-[12px] text-[#ffb1c3] tracking-wider">
                    {item.step}
                  </div>
                  <h2 className="mt-2 font-sans text-[20px] leading-[28px] font-semibold text-[#e2e2e2]">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-[14px] leading-[20px] text-[#9e8c8f]">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-14">
              <div className="flex items-baseline justify-between gap-4 mb-8">
                <h2 className="font-sans text-[20px] leading-[28px] font-semibold text-[#e2e2e2]">
                  Course Curriculum
                </h2>
                <span className="font-mono text-[12px] text-[#9e8c8f] tabular-nums whitespace-nowrap">
                  1,956 words total
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-12">
                <ChapterList
                  label="A1.1"
                  totalLabel="1,088 words"
                  chapters={A1_1_CHAPTERS}
                />
                <ChapterList
                  label="A1.2"
                  totalLabel="868 words"
                  chapters={A1_2_CHAPTERS}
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
