'use client';

import { computeWheelRotation } from '@/lib/games/roleta';
import { track } from '@vercel/analytics';
import { RotateCw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface RoletaGameProps {
  phonemeLabel: string;
  words: string[];
}

const SPIN_DURATION_MS = 3800;
const SPIN_EASING = 'cubic-bezier(0.12, 0.8, 0.16, 1)';

const WHEEL_SIZE = 400;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = 186;
const PEG_RADIUS = 193;
const LABEL_INNER_RADIUS = 68;
const LABEL_OUTER_RADIUS = 162;
const LABEL_FONT_SIZE = 16.5;

const SEGMENT_TONES = [
  'fill-sky-100',
  'fill-sun-100',
  'fill-coral-50',
  'fill-cream-100',
  'fill-violet-100',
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
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [resultIndex, setResultIndex] = useState<number | null>(null);
  const indexRef = useRef<number | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    []
  );

  const spin = useCallback(() => {
    if (spinning || words.length === 0) return;

    const { rotation: nextRotation, targetIndex } = computeWheelRotation({
      count: words.length,
      previousIndex: indexRef.current,
      currentRotation: rotation,
    });

    indexRef.current = targetIndex;
    setResultIndex(null);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finish = () => {
      setRotation(nextRotation);
      setSpinning(false);
      setResultIndex(targetIndex);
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

    setSpinning(true);
    setRotation(nextRotation);
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      finish();
    }, SPIN_DURATION_MS + 80);
  }, [phonemeLabel, rotation, spinning, words.length]);

  const resultWord =
    resultIndex !== null && resultIndex >= 0 && resultIndex < words.length
      ? words[resultIndex]
      : null;
  const showResult = resultWord !== null && !spinning;
  const span = words.length > 0 ? 360 / words.length : 0;

  return (
    <section
      aria-label={`Roleta do fonema ${phonemeLabel}`}
      className="rounded-2xl border border-neutral-200 bg-white p-5 text-center sm:p-8"
    >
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
            className="absolute inset-0 block overflow-hidden rounded-full shadow-sm will-change-transform"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning
                ? `transform ${SPIN_DURATION_MS}ms ${SPIN_EASING}`
                : 'none',
            }}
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
