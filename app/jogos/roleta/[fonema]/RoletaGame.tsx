'use client';

import { pickNextIndex } from '@/lib/games/roleta';
import { track } from '@vercel/analytics';
import { RotateCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface RoletaGameProps {
  phonemeLabel: string;
  words: string[];
}

const SPIN_DURATION_MS = 1400;
const SPIN_INTERVAL_MS = 90;

type SpinTimers = {
  interval?: ReturnType<typeof setInterval>;
  timeout?: ReturnType<typeof setTimeout>;
};

export default function RoletaGame({ phonemeLabel, words }: RoletaGameProps) {
  const [index, setIndex] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const timersRef = useRef<SpinTimers>({});
  const indexRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    const timers = timersRef.current;
    if (timers.interval) clearInterval(timers.interval);
    if (timers.timeout) clearTimeout(timers.timeout);
    timersRef.current = {};
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const spin = useCallback(() => {
    if (spinning || words.length === 0) return;

    clearTimers();
    setSpinning(true);

    const finish = () => {
      const next = pickNextIndex(words.length, indexRef.current);
      indexRef.current = next;
      setIndex(next);
      setSpinning(false);
      try {
        track('roleta_spin', { fonema: phonemeLabel });
      } catch {
        // Analytics é opcional; nunca deve travar o jogo.
      }
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      finish();
      return;
    }

    timersRef.current.interval = setInterval(() => {
      const next = pickNextIndex(words.length, indexRef.current);
      indexRef.current = next;
      setIndex(next);
    }, SPIN_INTERVAL_MS);

    timersRef.current.timeout = setTimeout(() => {
      if (timersRef.current.interval) clearInterval(timersRef.current.interval);
      timersRef.current = {};
      finish();
    }, SPIN_DURATION_MS);
  }, [clearTimers, phonemeLabel, spinning, words]);

  const currentWord =
    index === null || index < 0 || index >= words.length ? null : words[index];

  return (
    <section
      aria-label={`Roleta do fonema ${phonemeLabel}`}
      className="rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-10"
    >
      <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
        Fonema {phonemeLabel}
      </p>

      <div
        className="mt-6 flex min-h-[88px] items-center justify-center"
        aria-hidden={spinning}
      >
        {currentWord ? (
          <span className="break-words font-display text-5xl font-extrabold leading-tight text-gray-900 sm:text-6xl">
            {currentWord}
          </span>
        ) : (
          <span className="text-base text-gray-400">
            Toque em “Girar a roleta” para sortear uma palavra
          </span>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {!spinning && currentWord ? `Palavra sorteada: ${currentWord}` : ''}
      </p>

      <button
        type="button"
        onClick={spin}
        disabled={spinning}
        className="mt-8 inline-flex items-center justify-center gap-2 rounded-full bg-orange-500 px-8 py-3.5 text-base font-medium text-white transition-colors hover:bg-orange-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
      >
        <RotateCw
          className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        {spinning
          ? 'Girando…'
          : currentWord
            ? 'Girar novamente'
            : 'Girar a roleta'}
      </button>

      <p className="mt-4 text-xs text-gray-400">
        {words.length} palavras com o som {phonemeLabel}
      </p>
    </section>
  );
}
