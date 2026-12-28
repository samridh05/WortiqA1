import { useEffect, useRef, useState } from 'react';
import { ApiError, explainWrongAnswer } from '../api/client';
import type { QuestionType } from '../types/api';

export interface AiTutorCardProps {
  wordId: number;
  questionType: QuestionType;
  selectedAnswer: string;
  correctAnswer: string;
  className?: string;
}

export function AiTutorCard({
  wordId,
  questionType,
  selectedAnswer,
  correctAnswer,
  className = '',
}: AiTutorCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    requestIdRef.current += 1;
    setExpanded(false);
    setLoading(false);
    setExplanation(null);
    setRemaining(null);
    setError(null);
  }, [wordId, questionType, selectedAnswer, correctAnswer]);

  const handleToggle = async () => {
    if (explanation !== null) {
      setExpanded((prev) => !prev);
      return;
    }

    if (loading) return;
    const reqId = ++requestIdRef.current;
    setExpanded(true);
    setLoading(true);
    setError(null);

    try {
      const response = await explainWrongAnswer({
        wordId,
        questionType,
        selectedAnswer,
        correctAnswer,
      });
      if (requestIdRef.current !== reqId) return;
      setExplanation(response.explanation);
      setRemaining(response.remainingDailyQuota);
    } catch (err) {
      if (requestIdRef.current !== reqId) return;
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not load explanation right now. Please try again.');
      }
    } finally {
      if (requestIdRef.current === reqId) {
        setLoading(false);
      }
    }
  };

  const showPanel = expanded && (loading || explanation !== null || error !== null);

  return (
    <div className={`flex flex-col items-start gap-2 ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading}
        aria-expanded={expanded}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#00dbe9]/35 bg-[#002f33]/55 px-3 py-1.5 text-xs font-medium text-[#e2e2e2] transition-all duration-200 hover:border-[#00dbe9]/65 hover:bg-[#002f33]/85 hover:shadow-[0_0_12px_rgba(0,219,233,0.18)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? (
          <span
            className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#00dbe9]/30 border-t-[#00dbe9]"
            aria-hidden="true"
          />
        ) : (
          <span
            className="material-symbols-outlined text-[15px] text-[#00dbe9]"
            aria-hidden="true"
          >
            psychology
          </span>
        )}
        <span>
          {loading
            ? 'Explaining...'
            : explanation !== null && expanded
              ? 'Hide explanation'
              : 'Explain why'}
        </span>
      </button>

      {showPanel && (
        <div className="glass-surface w-full rounded-2xl border-[#00dbe9]/25 bg-[#1b1b1b]/85 px-4 py-3 text-left shadow-[0_0_16px_rgba(0,219,233,0.08)]">
          {loading && (
            <p className="text-xs text-[#e5bcc4]">Analyzing this answer...</p>
          )}

          {!loading && error && (
            <p role="alert" className="text-xs leading-relaxed text-[#ffb4ab]">
              {error}
            </p>
          )}

          {!loading && explanation !== null && (
            <div className="space-y-1.5">
              <p className="text-sm leading-relaxed text-[#e2e2e2]">{explanation}</p>
              {remaining !== null && (
                <p className="text-[11px] text-[#e5bcc4]/75">
                  {remaining} AI {remaining === 1 ? 'explanation' : 'explanations'} left today
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AiTutorCard;
