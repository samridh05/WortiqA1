import { useEffect, useRef, useState } from 'react';
import { ApiError, generateWordExample } from '../api/client';

export interface AiExampleButtonProps {
  wordId: number;
  onGenerated: (exampleDe: string, exampleEn: string) => void;
  disabled?: boolean;
  className?: string;
}

export function AiExampleButton({
  wordId,
  onGenerated,
  disabled = false,
  className = '',
}: AiExampleButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    requestIdRef.current += 1;
    setLoading(false);
    setError(null);
  }, [wordId]);

  const handleClick = async () => {
    if (loading || disabled) return;
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const response = await generateWordExample(wordId);
      if (requestIdRef.current !== reqId) return;
      onGenerated(response.exampleDe, response.exampleEn);
    } catch (err) {
      if (requestIdRef.current !== reqId) return;
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not generate an example right now. Please try again.');
      }
    } finally {
      if (requestIdRef.current === reqId) {
        setLoading(false);
      }
    }
  };

  return (
    <div className={`inline-flex flex-col items-start gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || loading}
        className="glass-surface inline-flex items-center gap-1.5 rounded-full border-[#00dbe9]/30 bg-[#002f33]/40 px-3.5 py-1.5 text-xs font-medium text-[#e2e2e2] transition-all duration-200 hover:border-[#00dbe9]/60 hover:bg-[#002f33]/70 hover:shadow-[0_0_14px_rgba(0,219,233,0.2)] disabled:cursor-not-allowed disabled:opacity-50"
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
            auto_awesome
          </span>
        )}
        <span>{loading ? 'Generating...' : 'Generate Example'}</span>
      </button>

      {error && (
        <p role="alert" className="max-w-sm text-xs leading-snug text-[#ffb4ab]">
          {error}
        </p>
      )}
    </div>
  );
}

export default AiExampleButton;
