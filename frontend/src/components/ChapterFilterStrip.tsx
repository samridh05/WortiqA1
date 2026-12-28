export interface ChapterFilterStripProps {
  selectedChapters: number[];
  onChange: (chapters: number[]) => void;
  chapterNumbers?: number[];
  className?: string;
}

const DEFAULT_CHAPTERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const A11_CHAPTERS = [1, 2, 3, 4, 5, 6];
const A12_CHAPTERS = [7, 8, 9, 10, 11, 12];

function arraysMatchExact(selected: number[], target: number[]): boolean {
  if (selected.length !== target.length) return false;
  const set = new Set(selected);
  return target.every((n) => set.has(n));
}

export function ChapterFilterStrip({
  selectedChapters,
  onChange,
  chapterNumbers = DEFAULT_CHAPTERS,
  className = '',
}: ChapterFilterStripProps) {
  const availableSet = new Set(chapterNumbers);
  const a11 = A11_CHAPTERS.filter((n) => availableSet.has(n));
  const a12 = A12_CHAPTERS.filter((n) => availableSet.has(n));

  const isAllSelected =
    selectedChapters.length === 0 ||
    (chapterNumbers.length > 0 && arraysMatchExact(selectedChapters, chapterNumbers));
  const isA11Selected = a11.length > 0 && arraysMatchExact(selectedChapters, a11);
  const isA12Selected = a12.length > 0 && arraysMatchExact(selectedChapters, a12);

  const normalize = (next: number[]) => {
    const unique = Array.from(new Set(next))
      .filter((n) => availableSet.has(n))
      .sort((a, b) => a - b);
    if (unique.length === 0 || unique.length === chapterNumbers.length) {
      return [];
    }
    return unique;
  };

  const handleGroupClick = (group: number[], isExactActive: boolean) => {
    if (isExactActive) {
      onChange([]);
    } else {
      onChange(normalize(group));
    }
  };

  const handleChapterToggle = (num: number) => {
    const exists = selectedChapters.includes(num);
    const next = exists
      ? selectedChapters.filter((n) => n !== num)
      : [...selectedChapters, num];
    onChange(normalize(next));
  };

  return (
    <div
      role="group"
      aria-label="Chapter Filter"
      className={`flex flex-wrap items-center justify-center gap-2 ${className}`}
    >
      <button
        type="button"
        aria-pressed={isAllSelected}
        onClick={() => onChange([])}
        className={`h-8 px-3.5 rounded-full text-xs leading-none font-medium inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 active:scale-95 ${
          isAllSelected ? 'chip-active' : 'chip-inactive'
        }`}
      >
        All Chapters
      </button>

      {a11.length > 0 && (
        <button
          type="button"
          aria-pressed={isA11Selected}
          onClick={() => handleGroupClick(a11, isA11Selected)}
          className={`h-8 px-3 rounded-full font-mono text-xs leading-none font-medium inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 active:scale-95 ${
            isA11Selected ? 'chip-active' : 'chip-inactive'
          }`}
        >
          A1.1
        </button>
      )}

      {a12.length > 0 && (
        <button
          type="button"
          aria-pressed={isA12Selected}
          onClick={() => handleGroupClick(a12, isA12Selected)}
          className={`h-8 px-3 rounded-full font-mono text-xs leading-none font-medium inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 active:scale-95 ${
            isA12Selected ? 'chip-active' : 'chip-inactive'
          }`}
        >
          A1.2
        </button>
      )}

      <span className="w-px h-4 bg-[#5c3f45]/40 mx-0.5 hidden sm:inline-block" />

      {chapterNumbers.map((num) => {
        const isActive = selectedChapters.includes(num);
        return (
          <button
            key={num}
            type="button"
            aria-label={`Chapter ${num}`}
            aria-pressed={isActive}
            onClick={() => handleChapterToggle(num)}
            className={`w-8 h-8 rounded-full font-mono text-xs leading-none font-medium tabular-nums inline-flex items-center justify-center transition-all duration-200 active:scale-95 ${
              isActive ? 'chip-active' : 'chip-inactive'
            }`}
          >
            {num}
          </button>
        );
      })}
    </div>
  );
}
