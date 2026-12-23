'use client';

import RoletaWheelSvg from '@/components/games/RoletaWheelSvg';
import EmailCaptureForm from '@/components/leads/EmailCaptureForm';
import {
  computeWheelRotation,
  countBoundaryCrossings,
  createCubicBezierEasing,
} from '@/lib/games/roleta';
import { createRoletaAudio, type RoletaAudio } from '@/lib/games/roletaAudio';
import { track } from '@vercel/analytics';
import { RotateCw, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface RoletaGameProps {
  phonemeLabel: string;
  phoneme?: string;
  words: string[];
}

const SPIN_DURATION_MS = 3800;
const SPIN_EASING = createCubicBezierEasing(0.12, 0.8, 0.16, 1);
const MIN_TICK_INTERVAL_MS = 45;
const POINTER_FLICK_DEG = 16;
const SOUND_STORAGE_KEY = 'roleta-sound';
const NUDGE_DISMISSED_KEY = 'roleta-nudge-dismissed';

export default function RoletaGame({
  phonemeLabel,
  phoneme,
  words,
}: RoletaGameProps) {
  const [spinning, setSpinning] = useState(false);
  const [resultIndex, setResultIndex] = useState<number | null>(null);
  const [hasRevealed, setHasRevealed] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const rotationRef = useRef(0);
  const indexRef = useRef<number | null>(null);
  const wheelRef = useRef<HTMLSpanElement>(null);
  const pointerRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef<number | null>(null);
  const audioRef = useRef<RoletaAudio | null>(null);
  const soundOnRef = useRef(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SOUND_STORAGE_KEY) === 'off') {
        soundOnRef.current = false;
        setSoundOn(false);
      }
      if (window.sessionStorage.getItem(NUDGE_DISMISSED_KEY) === '1') {
        setNudgeDismissed(true);
      }
    } catch {
      // Armazenamento indisponível: mantém o som ligado e mostra a sugestão.
    }
  }, []);

  const dismissNudge = useCallback(() => {
    setNudgeDismissed(true);
    try {
      window.sessionStorage.setItem(NUDGE_DISMISSED_KEY, '1');
    } catch {
      // sessionStorage indisponível: some só nesta visita.
    }
  }, []);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      audioRef.current?.dispose();
      audioRef.current = null;
    },
    []
  );

  const flickPointer = useCallback(() => {
    const el = pointerRef.current;
    if (!el || typeof el.animate !== 'function') return;
    if (typeof el.getAnimations === 'function') {
      el.getAnimations().forEach((animation) => animation.cancel());
    }
    el.animate(
      [
        { transform: 'rotate(0deg)' },
        { transform: `rotate(${POINTER_FLICK_DEG}deg)` },
        { transform: 'rotate(0deg)' },
      ],
      { duration: 140, easing: 'ease-out' }
    );
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundOnRef.current;
    soundOnRef.current = next;
    setSoundOn(next);
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, next ? 'on' : 'off');
    } catch {
      // localStorage indisponível: preferência vale só para esta visita.
    }
    if (next) {
      if (!audioRef.current) audioRef.current = createRoletaAudio();
      audioRef.current?.playTick(1.1);
    }
  }, []);

  const spin = useCallback(() => {
    if (spinning || words.length === 0) return;

    const count = words.length;
    const { rotation: targetRotation, targetIndex } = computeWheelRotation({
      count,
      previousIndex: indexRef.current,
      currentRotation: rotationRef.current,
    });

    indexRef.current = targetIndex;
    setResultIndex(null);

    // O AudioContext precisa nascer dentro do gesto do usuário (clique).
    if (soundOnRef.current && !audioRef.current) {
      audioRef.current = createRoletaAudio();
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finish = () => {
      rotationRef.current = targetRotation;
      if (wheelRef.current) {
        wheelRef.current.style.transform = `rotate(${targetRotation}deg)`;
      }
      rafRef.current = null;
      setSpinning(false);
      setResultIndex(targetIndex);
      setHasRevealed(true);
      if (soundOnRef.current) audioRef.current?.playWin();
      try {
        track('roleta_spin', { fonema: phonemeLabel });
      } catch {
        // Analytics é opcional; nunca deve travar o jogo.
      }
    };

    if (reducedMotion) {
      finish();
      return;
    }

    const startRotation = rotationRef.current;
    const delta = targetRotation - startRotation;
    const startedAt = performance.now();
    let previousAngle = startRotation;
    let lastTickAt = 0;

    setSpinning(true);

    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / SPIN_DURATION_MS);
      const angle = startRotation + delta * SPIN_EASING(progress);

      rotationRef.current = angle;
      if (wheelRef.current) {
        wheelRef.current.style.transform = `rotate(${angle}deg)`;
      }

      const crossings = countBoundaryCrossings(previousAngle, angle, count);
      previousAngle = angle;

      if (crossings > 0 && now - lastTickAt >= MIN_TICK_INTERVAL_MS) {
        lastTickAt = now;
        if (soundOnRef.current) {
          audioRef.current?.playTick(0.94 + Math.random() * 0.12);
        }
        flickPointer();
      }

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        finish();
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, [flickPointer, phonemeLabel, spinning, words.length]);

  const resultWord =
    resultIndex !== null && resultIndex >= 0 && resultIndex < words.length
      ? words[resultIndex]
      : null;
  const showResult = resultWord !== null && !spinning;

  return (
    <section
      aria-label={`Roleta do fonema ${phonemeLabel}`}
      className="relative rounded-2xl border border-neutral-200 bg-white p-4 text-center sm:p-8"
    >
      <button
        type="button"
        onClick={toggleSound}
        aria-label={soundOn ? 'Desligar som' : 'Ligar som'}
        aria-pressed={soundOn}
        className="absolute right-3 top-3 z-30 inline-flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 sm:right-4 sm:top-4"
      >
        {soundOn ? (
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <div className="relative mx-auto mt-3 aspect-square w-full max-w-[440px]">
        {/* Sombra no chão, para dar profundidade à roleta */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1/2 h-5 w-[82%] -translate-x-1/2 rounded-full bg-violet-950/15 blur-md"
        />

        <button
          type="button"
          onClick={spin}
          disabled={spinning}
          aria-label="Girar a roleta"
          className="absolute inset-0 block h-full w-full cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 disabled:cursor-wait"
        >
          <span
            ref={wheelRef}
            className="absolute inset-0 block overflow-hidden rounded-full shadow-sm will-change-transform"
            style={{ transform: 'rotate(0deg)' }}
          >
            <RoletaWheelSvg words={words} />
          </span>
        </button>

        {/* Ponteiro fixo sobre a borda superior */}
        <div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 drop-shadow-md">
          <span
            ref={pointerRef}
            className="block"
            style={{ transformOrigin: '50% 22%' }}
          >
            <svg width="46" height="54" viewBox="0 0 40 48" aria-hidden="true">
              <path
                d="M20 44 L5 12 Q2 5 9 5 H31 Q38 5 35 12 Z"
                className="fill-coral-700 stroke-white"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              <path
                d="M13 11 Q13 8 16 8"
                className="fill-none stroke-white/60"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="20" cy="15" r="4.2" className="fill-white" />
            </svg>
          </span>
        </div>

        {/* Botão central fixo com o fonema */}
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="relative flex h-[72px] w-[72px] items-center justify-center sm:h-[84px] sm:w-[84px]">
            <span
              aria-hidden="true"
              className="absolute inset-0 translate-y-[3px] rounded-full bg-coral-800"
            />
            <span className="relative flex h-full w-full items-center justify-center rounded-full border-4 border-white bg-coral-700">
              <span
                aria-hidden="true"
                className="absolute left-[20%] top-[11%] h-[10%] w-[27%] -rotate-[24deg] rounded-full bg-white/35"
              />
              <span className="font-mono text-base font-semibold text-white sm:text-lg">
                {phonemeLabel}
              </span>
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex min-h-[96px] flex-col items-center justify-center">
        {showResult ? (
          <>
            <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-neutral-600">
              <Sparkles className="h-4 w-4 text-coral-700" aria-hidden="true" />
              Palavra sorteada
            </p>
            <p
              key={resultIndex}
              className="mt-1 animate-in font-display text-4xl font-bold leading-tight text-violet-950 duration-300 fade-in zoom-in-50 sm:text-5xl"
            >
              {resultWord}
            </p>
            <p className="mt-1.5 text-sm text-neutral-600">
              Diga em voz alta com a criança!
            </p>
          </>
        ) : (
          <p className="text-base text-neutral-600">
            {spinning ? 'Girando…' : 'Toque em “Girar a roleta” para começar'}
          </p>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {showResult && resultWord ? `Palavra sorteada: ${resultWord}` : ''}
      </p>

      <button
        type="button"
        onClick={spin}
        disabled={spinning}
        className="mt-2 inline-flex items-center justify-center gap-2 rounded-md bg-coral-700 px-8 py-3.5 text-base font-semibold text-white transition-colors hover:bg-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
      >
        <RotateCw
          className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        {spinning
          ? 'Girando…'
          : showResult
            ? 'Girar de novo'
            : 'Girar a roleta'}
      </button>

      <p className="mt-4 text-xs text-neutral-600">
        {words.length} palavras com o som {phonemeLabel}
      </p>

      {hasRevealed && !nudgeDismissed ? (
        <div className="fixed inset-x-4 bottom-4 z-40 animate-in duration-300 fade-in slide-in-from-bottom-4 sm:inset-x-auto sm:bottom-6 sm:left-6 sm:mx-0 sm:w-[400px]">
          <div className="relative rounded-2xl border border-neutral-200 bg-white p-4 text-left shadow-sm sm:p-5">
            <button
              type="button"
              onClick={dismissNudge}
              aria-label="Fechar sugestão de e-mail"
              className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="pr-7">
              <EmailCaptureForm
                source="roleta-result"
                phoneme={phoneme}
                heading={`Quer receber mais palavras e atividades do ${phonemeLabel} por e-mail?`}
              />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
