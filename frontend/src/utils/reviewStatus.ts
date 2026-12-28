const APP_TIMEZONE = 'Asia/Kolkata';
const MS_PER_DAY = 86_400_000;

export interface LearnedReviewStatus {
  isLearned: boolean;
  detail: string | null;
  isDue: boolean;
}

function parseIsoDateToUtcMs(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const parsed = new Date(utcMs);

  if (
    Number.isNaN(utcMs) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return utcMs;
}

export function getAppTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function getLearnedReviewStatus(word: {
  isLearned: boolean;
  nextReviewDate?: string | null;
}): LearnedReviewStatus {
  if (!word.isLearned) {
    return { isLearned: false, detail: null, isDue: false };
  }

  if (!word.nextReviewDate) {
    return { isLearned: true, detail: null, isDue: false };
  }

  const targetMs = parseIsoDateToUtcMs(word.nextReviewDate);
  const todayMs = parseIsoDateToUtcMs(getAppTodayIso());
  if (targetMs === null || todayMs === null) {
    return { isLearned: true, detail: null, isDue: false };
  }

  const delta = Math.round((targetMs - todayMs) / MS_PER_DAY);
  if (delta <= 0) {
    return { isLearned: true, detail: 'Due today', isDue: true };
  }
  if (delta === 1) {
    return { isLearned: true, detail: 'Review tomorrow', isDue: false };
  }
  return { isLearned: true, detail: `Review in ${delta} days`, isDue: false };
}
