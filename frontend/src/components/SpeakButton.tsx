import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';

export interface SpeakButtonProps {
  text: string;
  lang?: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window
  );
}

function pickPreferredVoice(lang: string): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;

  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const normalizedLang = lang.toLowerCase();
  const baseLang = normalizedLang.split('-')[0];

  return (
    voices.find((voice) => voice.lang.toLowerCase() === normalizedLang) ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith(`${baseLang}-`)) ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith(baseLang)) ??
    null
  );
}

const SIZE_CLASSES: Record<NonNullable<SpeakButtonProps['size']>, { button: string; icon: string }> = {
  sm: {
    button: 'w-8 h-8',
    icon: 'text-[17px]',
  },
  md: {
    button: 'w-10 h-10',
    icon: 'text-[20px]',
  },
};

export function SpeakButton({
  text,
  lang = 'de-DE',
  label,
  size = 'md',
  className = '',
}: SpeakButtonProps): JSX.Element | null {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const supported = isSpeechSynthesisSupported();

  const stopOwnSpeech = useCallback(() => {
    if (!supported) return;
    if (activeUtteranceRef.current !== null) {
      activeUtteranceRef.current = null;
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [supported]);

  useEffect(() => {
    stopOwnSpeech();
  }, [text, lang, stopOwnSpeech]);

  useEffect(() => {
    return () => {
      if (supported && activeUtteranceRef.current !== null) {
        activeUtteranceRef.current = null;
        window.speechSynthesis.cancel();
      }
    };
  }, [supported]);

  if (!supported) {
    return null;
  }

  const trimmedText = text.trim();
  const buttonLabel = label ?? (trimmedText ? `Listen to ${trimmedText}` : 'Listen');
  const sizeConfig = SIZE_CLASSES[size];

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!trimmedText) return;

    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new window.SpeechSynthesisUtterance(trimmedText);
    utterance.lang = lang;
    utterance.rate = 0.92;

    const voice = pickPreferredVoice(lang);
    if (voice) {
      utterance.voice = voice;
    }

    activeUtteranceRef.current = utterance;
    setIsSpeaking(true);

    utterance.onend = () => {
      if (activeUtteranceRef.current === utterance) {
        activeUtteranceRef.current = null;
        setIsSpeaking(false);
      }
    };

    utterance.onerror = () => {
      if (activeUtteranceRef.current === utterance) {
        activeUtteranceRef.current = null;
        setIsSpeaking(false);
      }
    };

    synth.speak(utterance);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!trimmedText}
      aria-label={buttonLabel}
      title={buttonLabel}
      aria-pressed={isSpeaking}
      className={`inline-flex items-center justify-center rounded-full border shrink-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00dbe9]/60 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${
        sizeConfig.button
      } ${
        isSpeaking
          ? 'bg-[#002f33] border-[#00dbe9]/80 text-[#00dbe9] cyan-glow'
          : 'bg-[#1b1b1b] border-[#5c3f45]/45 text-[#e5bcc4] hover:bg-[#002f33]/60 hover:border-[#00a0aa]/75 hover:text-[#00dbe9]'
      } ${className}`}
    >
      <span
        className={`material-symbols-outlined ${sizeConfig.icon} ${
          isSpeaking ? 'animate-pulse text-[#00dbe9]' : ''
        }`}
      >
        {isSpeaking ? 'graphic_eq' : 'volume_up'}
      </span>
    </button>
  );
}
