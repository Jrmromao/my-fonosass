'use client';

import {
  computeWheelRotation,
  countBoundaryCrossings,
  createCubicBezierEasing,
} from '@/lib/games/roleta';
import { createRoletaAudio, type RoletaAudio } from '@/lib/games/roletaAudio';
import { track } from '@vercel/analytics';
import { RotateCw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface RoletaGameProps {
  phonemeLabel: string;
  words: string[];
}

const SPIN_DURATION_MS = 3800;
const SPIN_EASING = createCubicBezierEasing(0.12, 0.8, 0.16, 1);
const MIN_TICK_INTERVAL_MS = 45;
const POINTER_FLICK_DEG = 16;
const SOUND_STORAGE_KEY = 'roleta-sound';

const WHEEL_SIZE = 400;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = 186;
const PEG_RADIUS = 193;
const LABEL_INNER_RADIUS = 68;
const LABEL_OUTER_RADIUS = 162;
const LABEL_FONT_SIZE = 16.5;

const SEGMENT_TONES = [
  'fill-sky-300',
  'fill-sun-300',
  'fill-coral-300',
  'fill-violet-300',
  'fill-coral-200',
] as const;

function polarPoint(radius: number, angleDeg: number) {
  const radians = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: WHEEL_CENTER + radius * Math.cos(radians),
    y: WHEEL_CENTER + radius * Math.sin(radians),
  };
}

function segmentPath(index: number, count: number) {
  const span = 360 / count;
  const from = polarPoint(WHEEL_RADIUS, index * span);
  const to = polarPoint(WHEEL_RADIUS, index * span + span);

  return [
    `M ${WHEEL_CENTER} ${WHEEL_CENTER}`,
    `L ${from.x.toFixed(2)} ${from.y.toFixed(2)}`,
    `A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 0 1 ${to.x.toFixed(2)} ${to.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function segmentTone(index: number, count: number) {
  const tone = SEGMENT_TONES[index % SEGMENT_TONES.length];
  if (index === count - 1 && tone === SEGMENT_TONES[0] && count > 1) {
    return SEGMENT_TONES[1];
  }
  return tone;
}

export default function RoletaGame({ phonemeLabel, words }: RoletaGameProps) {
  const [spinning, setSpinning] = useState(false);
  const [resultIndex, setResultIndex] = useState<number | null>(null);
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
    } catch {
      // localStorage indisponível: mantém o som ligado.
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
  const span = words.length > 0 ? 360 / words.length : 0;

  return (
    <section
      aria-label={`Roleta do fonema ${phonemeLabel}`}
      className="relative rounded-2xl border border-neutral-200 bg-white p-5 text-center sm:p-8"
    >
      <button
        type="button"
        onClick={toggleSound}
        aria-label={soundOn ? 'Desligar som' : 'Ligar som'}
        aria-pressed={soundOn}
        className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
      >
        {soundOn ? (
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <p className="font-mono text-sm text-neutral-600">
        Fonema {phonemeLabel}
      </p>

      <div className="relative mx-auto mt-5 aspect-square w-full max-w-[340px]">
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
            <svg
              viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
              className="h-full w-full"
              aria-hidden="true"
            >
              {/* Aro em camadas: borda escura, bisel claro e anel interno */}
              <circle
                cx={WHEEL_CENTER}
                cy={WHEEL_CENTER}
                r={198}
                className="fill-coral-800"
              />
              <circle
                cx={WHEEL_CENTER}
                cy={WHEEL_CENTER}
                r={193}
                className="fill-coral-600"
              />
              <circle
                cx={WHEEL_CENTER}
                cy={WHEEL_CENTER}
                r={187}
                className="fill-coral-300"
              />

              {words.map((word, index) => (
                <path
                  key={`segment-${word}`}
                  d={segmentPath(index, words.length)}
                  className={`${segmentTone(index, words.length)} stroke-white`}
                  strokeWidth={2.5}
                />
              ))}

              {/* Pinos do aro */}
              {words.map((word, index) => {
                const peg = polarPoint(PEG_RADIUS, index * span);
                return (
                  <circle
                    key={`peg-${word}`}
                    cx={peg.x}
                    cy={peg.y}
                    r={4}
                    className="fill-white stroke-coral-800"
                    strokeWidth={1.5}
                  />
                );
              })}

              {words.map((word, index) => {
                const angle = index * span + span / 2;
                const isLeftSide = angle > 180 && angle < 360;

                if (isLeftSide) {
                  return (
                    <g
                      key={`label-${word}`}
                      transform={`rotate(${angle} ${WHEEL_CENTER} ${WHEEL_CENTER})`}
                    >
                      <text
                        x={WHEEL_CENTER}
                        y={WHEEL_CENTER - LABEL_OUTER_RADIUS}
                        transform={`rotate(90 ${WHEEL_CENTER} ${WHEEL_CENTER - LABEL_OUTER_RADIUS})`}
                        textAnchor="start"
                        dominantBaseline="central"
                        className="fill-violet-950 font-display font-bold"
                        style={{ fontSize: LABEL_FONT_SIZE }}
                      >
                        {word}
                      </text>
                    </g>
                  );
                }

                return (
                  <g
                    key={`label-${word}`}
                    transform={`rotate(${angle} ${WHEEL_CENTER} ${WHEEL_CENTER})`}
                  >
                    <text
                      x={WHEEL_CENTER}
                      y={WHEEL_CENTER - LABEL_INNER_RADIUS}
                      transform={`rotate(-90 ${WHEEL_CENTER} ${WHEEL_CENTER - LABEL_INNER_RADIUS})`}
                      textAnchor="start"
                      dominantBaseline="central"
                      className="fill-violet-950 font-display font-bold"
                      style={{ fontSize: LABEL_FONT_SIZE }}
                    >
                      {word}
                    </text>
                  </g>
                );
              })}
            </svg>
          </span>
        </button>

        {/* Ponteiro fixo sobre a borda superior */}
        <div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 drop-shadow-md">
          <span
            ref={pointerRef}
            className="block"
            style={{ transformOrigin: '50% 22%' }}
          >
            <svg width="42" height="50" viewBox="0 0 40 48" aria-hidden="true">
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
          <div className="relative flex h-[68px] w-[68px] items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute inset-0 translate-y-[3px] rounded-full bg-coral-800"
            />
            <span className="relative flex h-full w-full items-center justify-center rounded-full border-4 border-white bg-coral-700">
              <span
                aria-hidden="true"
                className="absolute left-[13px] top-[7px] h-[7px] w-[15px] -rotate-[24deg] rounded-full bg-white/35"
              />
              <span className="font-mono text-base font-semibold text-white">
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
    </section>
  );
}
