import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, createWord } from '../api/client';
import type {
  ChapterResponse,
  CreateWordRequest,
  PartOfSpeech,
  VocabWordResponse,
} from '../types/api';

export interface AddWordModalProps {
  open: boolean;
  chapters: ChapterResponse[];
  defaultChapterNumber?: number;
  onClose: () => void;
  onCreated: (word: VocabWordResponse) => void;
}

const ARTICLE_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'der', label: 'der' },
  { value: 'die', label: 'die' },
  { value: 'das', label: 'das' },
  { value: 'der/die', label: 'der/die' },
  { value: 'der/das', label: 'der/das' },
  { value: 'die/das', label: 'die/das' },
] as const;

const POS_OPTIONS: ReadonlyArray<{ value: PartOfSpeech; label: string }> = [
  { value: 'NOUN', label: 'Noun' },
  { value: 'VERB', label: 'Verb' },
  { value: 'ADJECTIVE', label: 'Adjective' },
  { value: 'ADVERB', label: 'Adverb' },
  { value: 'EXPRESSION', label: 'Expression' },
  { value: 'OTHER', label: 'Other' },
];

function toNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-xl bg-[#1b1b1b] border border-[#524346]/70 text-sm text-[#e2e2e2] placeholder:text-[#e5bcc4]/45 focus:outline-none focus:border-[#ffb1c3] focus:ring-1 focus:ring-[#ffb1c3]/60 transition-colors';

const SELECT_CLASS =
  'w-full appearance-none pl-4 pr-10 py-2.5 rounded-xl bg-[#1b1b1b] border border-[#524346]/70 text-sm text-[#e2e2e2] focus:outline-none focus:border-[#ffb1c3] focus:ring-1 focus:ring-[#ffb1c3]/60 transition-colors cursor-pointer';

const LABEL_CLASS = 'block text-xs font-medium text-[#e5bcc4] mb-1.5';

export function AddWordModal({
  open,
  chapters,
  defaultChapterNumber,
  onClose,
  onCreated,
}: AddWordModalProps): JSX.Element | null {
  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber),
    [chapters]
  );

  const initialChapter = useMemo(() => {
    if (
      defaultChapterNumber !== undefined &&
      sortedChapters.some((ch) => ch.chapterNumber === defaultChapterNumber)
    ) {
      return defaultChapterNumber;
    }
    return sortedChapters[0]?.chapterNumber ?? 1;
  }, [defaultChapterNumber, sortedChapters]);

  const [chapterNumber, setChapterNumber] = useState<number>(initialChapter);
  const [germanWord, setGermanWord] = useState('');
  const [article, setArticle] = useState('');
  const [pluralForm, setPluralForm] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState<PartOfSpeech>('NOUN');
  const [verbForms, setVerbForms] = useState('');
  const [englishMeaning, setEnglishMeaning] = useState('');
  const [exampleDe, setExampleDe] = useState('');
  const [exampleEn, setExampleEn] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;
    setChapterNumber(initialChapter);
    setGermanWord('');
    setArticle('');
    setPluralForm('');
    setPartOfSpeech('NOUN');
    setVerbForms('');
    setEnglishMeaning('');
    setExampleDe('');
    setExampleEn('');
    setErrorMessage(null);
    setSubmitting(false);
  }, [open, initialChapter]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, submitting, onClose]);

  if (!open) {
    return null;
  }

  const isNoun = partOfSpeech === 'NOUN';
  const isVerb = partOfSpeech === 'VERB';

  const handlePosChange = (nextPos: PartOfSpeech) => {
    setPartOfSpeech(nextPos);
    if (nextPos !== 'NOUN') {
      setArticle('');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedGerman = germanWord.trim();
    const trimmedEnglish = englishMeaning.trim();

    if (!chapterNumber || chapterNumber < 1) {
      setErrorMessage('Please select a chapter.');
      return;
    }

    if (!trimmedGerman) {
      setErrorMessage('Please enter a German word.');
      return;
    }

    if (!trimmedEnglish) {
      setErrorMessage('Please enter the English meaning.');
      return;
    }

    const payload: CreateWordRequest = {
      chapterNumber,
      germanWord: trimmedGerman,
      article: isNoun ? toNullable(article) : null,
      pluralForm: toNullable(pluralForm),
      partOfSpeech,
      verbForms: toNullable(verbForms),
      englishMeaning: trimmedEnglish,
      exampleDe: toNullable(exampleDe),
      exampleEn: toNullable(exampleEn),
    };

    setSubmitting(true);
    try {
      const created = await createWord(payload);
      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to save word. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0e0e0e]/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-word-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="glass-surface w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 md:p-7 border border-[#ffb1c3]/20 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.85)]">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2
              id="add-word-modal-title"
              className="font-space text-2xl font-bold text-[#e2e2e2] tracking-tight"
            >
              Add Word
            </h2>
            <p className="text-xs text-[#e5bcc4]/80 mt-1">
              Save a new vocabulary entry to your Netzwerk neu A1 bank.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            disabled={submitting}
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#2a2a2a] border border-[#524346]/60 text-[#e5bcc4] hover:text-[#e2e2e2] hover:border-[#ffb1c3]/60 inline-flex items-center justify-center transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl bg-[#93000a]/35 border border-[#ffb4ab]/35 px-4 py-3 text-sm text-[#ffb4ab]"
            >
              <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0">
                error
              </span>
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-word-chapter" className={LABEL_CLASS}>
                Chapter
              </label>
              <div className="relative">
                <select
                  id="add-word-chapter"
                  value={chapterNumber}
                  onChange={(e) => setChapterNumber(Number(e.target.value))}
                  className={SELECT_CLASS}
                >
                  {sortedChapters.length > 0 ? (
                    sortedChapters.map((ch) => (
                      <option key={ch.id} value={ch.chapterNumber}>
                        Ch. {ch.chapterNumber} — {ch.title}
                      </option>
                    ))
                  ) : (
                    Array.from({ length: 12 }, (_, i) => i + 1).map((num) => (
                      <option key={num} value={num}>
                        Chapter {num}
                      </option>
                    ))
                  )}
                </select>
                <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 inline-flex items-center justify-center text-[#e5bcc4] text-[18px] pointer-events-none">
                  expand_more
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="add-word-pos" className={LABEL_CLASS}>
                Part of Speech
              </label>
              <div className="relative">
                <select
                  id="add-word-pos"
                  value={partOfSpeech}
                  onChange={(e) => handlePosChange(e.target.value as PartOfSpeech)}
                  className={SELECT_CLASS}
                >
                  {POS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 inline-flex items-center justify-center text-[#e5bcc4] text-[18px] pointer-events-none">
                  expand_more
                </span>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="add-word-german" className={LABEL_CLASS}>
              German Word <span className="text-[#ffb1c3]">*</span>
            </label>
            <input
              id="add-word-german"
              type="text"
              required
              autoFocus
              maxLength={255}
              value={germanWord}
              onChange={(e) => setGermanWord(e.target.value)}
              placeholder={isNoun ? 'e.g. Bahnhof' : isVerb ? 'e.g. sprechen' : 'e.g. freundlich'}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-word-article" className={LABEL_CLASS}>
                Article
              </label>
              <div className="relative">
                <select
                  id="add-word-article"
                  value={isNoun ? article : ''}
                  disabled={!isNoun}
                  onChange={(e) => setArticle(e.target.value)}
                  className={`${SELECT_CLASS} disabled:opacity-45 disabled:cursor-not-allowed`}
                >
                  {ARTICLE_OPTIONS.map((opt) => (
                    <option key={opt.value || 'none'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 inline-flex items-center justify-center text-[#e5bcc4] text-[18px] pointer-events-none">
                  expand_more
                </span>
              </div>
              {!isNoun ? (
                <p className="text-[11px] text-[#e5bcc4]/55 mt-1">
                  Only applies to nouns.
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="add-word-plural" className={LABEL_CLASS}>
                Plural Form
              </label>
              <input
                id="add-word-plural"
                type="text"
                maxLength={255}
                value={pluralForm}
                onChange={(e) => setPluralForm(e.target.value)}
                placeholder="e.g. ¨-e, -n, -"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {isVerb ? (
            <div className="rounded-2xl bg-[#002f33]/40 border border-[#00a0aa]/45 p-3.5">
              <label
                htmlFor="add-word-verb-forms"
                className="flex items-center gap-1.5 text-xs font-medium text-[#00dbe9] mb-1.5"
              >
                <span className="material-symbols-outlined text-[15px]">bolt</span>
                <span>Verb Forms</span>
              </label>
              <input
                id="add-word-verb-forms"
                type="text"
                maxLength={255}
                value={verbForms}
                onChange={(e) => setVerbForms(e.target.value)}
                placeholder="e.g. er spricht, hat gesprochen"
                className={`${INPUT_CLASS} border-[#00a0aa]/50 focus:border-[#00dbe9] focus:ring-[#00dbe9]/50`}
              />
            </div>
          ) : (
            <div>
              <label htmlFor="add-word-verb-forms" className={LABEL_CLASS}>
                Verb Forms
              </label>
              <input
                id="add-word-verb-forms"
                type="text"
                maxLength={255}
                value={verbForms}
                onChange={(e) => setVerbForms(e.target.value)}
                placeholder="Optional conjugation / participle"
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div>
            <label htmlFor="add-word-english" className={LABEL_CLASS}>
              English Meaning <span className="text-[#ffb1c3]">*</span>
            </label>
            <input
              id="add-word-english"
              type="text"
              required
              maxLength={500}
              value={englishMeaning}
              onChange={(e) => setEnglishMeaning(e.target.value)}
              placeholder={isVerb ? 'e.g. to speak' : 'e.g. train station'}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-word-example-de" className={LABEL_CLASS}>
                German Example (optional)
              </label>
              <input
                id="add-word-example-de"
                type="text"
                maxLength={500}
                value={exampleDe}
                onChange={(e) => setExampleDe(e.target.value)}
                placeholder="e.g. Der Zug ist am Bahnhof."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="add-word-example-en" className={LABEL_CLASS}>
                English Example (optional)
              </label>
              <input
                id="add-word-example-en"
                type="text"
                maxLength={500}
                value={exampleEn}
                onChange={(e) => setExampleEn(e.target.value)}
                placeholder="e.g. The train is at the station."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#524346]/35">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-5 py-2.5 rounded-full cta-secondary text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full cta-primary text-sm font-semibold"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-[#66002c]/30 border-t-[#66002c] animate-spin" />
                  <span>Saving…</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">check</span>
                  <span>Save Word</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
