import { isChristmasSeason } from '@/lib/seasonal';
import { Gift, Snowflake, TreePine } from 'lucide-react';

// Falling flakes: position, size and timing are fixed so the server and the
// browser render the same markup (no Math.random). Negative delays start each
// flake part-way through its fall, so none sits still at the top on load.
const FLAKES = [
  { left: '3%', size: 16, delay: '-2s', duration: '13s' },
  { left: '11%', size: 22, delay: '-9s', duration: '16s' },
  { left: '20%', size: 14, delay: '-5s', duration: '12s' },
  { left: '29%', size: 18, delay: '-12s', duration: '15s' },
  { left: '38%', size: 14, delay: '-1s', duration: '11s' },
  { left: '47%', size: 20, delay: '-7s', duration: '14s' },
  { left: '56%', size: 16, delay: '-3.5s', duration: '12.5s' },
  { left: '64%', size: 24, delay: '-10s', duration: '17s' },
  { left: '72%', size: 14, delay: '-6s', duration: '11.5s' },
  { left: '80%', size: 20, delay: '-13s', duration: '15.5s' },
  { left: '88%', size: 16, delay: '-4s', duration: '13.5s' },
  { left: '96%', size: 18, delay: '-8s', duration: '14.5s' },
] as const;

/**
 * Sky-blue snow falling across the whole hero, behind its content. Place it
 * as the first child of a `relative overflow-hidden` section whose content
 * sits above it (`relative`). Hidden for visitors who ask for reduced motion.
 */
export function SeasonalSnow() {
  if (!isChristmasSeason()) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 select-none motion-reduce:hidden"
    >
      {FLAKES.map((f, i) => (
        <Snowflake
          key={i}
          size={f.size}
          strokeWidth={2}
          className="absolute top-0 text-sky-300 opacity-0 motion-safe:animate-snowfall"
          style={{
            left: f.left,
            animationDelay: f.delay,
            animationDuration: f.duration,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Red ornaments (tree, gift) in the corners the hero sheets leave free, with
 * a gentle bob (still for reduced motion). Place it inside the `relative`
 * container of the sheets.
 */
export function SeasonalOrnaments() {
  if (!isChristmasSeason()) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-10 select-none"
    >
      <TreePine
        size={40}
        strokeWidth={1.75}
        className="absolute -bottom-2 left-0 text-red-600 motion-safe:animate-gentle-bob"
      />
      <div className="absolute -bottom-4 right-0 rotate-6">
        <Gift
          size={36}
          strokeWidth={1.75}
          className="text-red-600 motion-safe:animate-gentle-bob"
        />
      </div>
    </div>
  );
}

/**
 * A Santa hat for the corner of a hero sheet, so the sheet "wears" it. Drawn
 * inline (lucide has no Santa hat). Place it inside the sheets' `relative`
 * container and position it with `className`.
 */
export function SeasonalSantaHat(props: { className?: string; size?: number }) {
  if (!isChristmasSeason()) return null;
  return <SantaHat {...props} />;
}

/**
 * The hat itself, with no season check: for callers that already decided
 * (e.g. a client component given the server's answer, so server and browser
 * render the same markup).
 */
export function SantaHat({
  className = '',
  size = 72,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute select-none ${className}`}
    >
      <svg
        viewBox="0 0 72 60"
        width={size}
        height={Math.round((size * 60) / 72)}
        className="drop-shadow-sm motion-safe:animate-gentle-bob"
      >
        {/* Hat body, folding over to the right */}
        <path
          d="M8 46 C10 24 24 9 42 8 C54 7 62 15 63 27 C57 21 51 20 46 22 C53 30 58 39 60 46 Z"
          className="fill-red-600"
        />
        {/* Shade on the fold */}
        <path
          d="M46 22 C51 20 57 21 63 27 C60 24 55 24 50 26 Z"
          className="fill-red-800"
        />
        {/* Pompom */}
        <circle
          cx="63"
          cy="29"
          r="7"
          className="fill-white stroke-neutral-200"
          strokeWidth="1.5"
        />
        {/* Fur trim */}
        <rect
          x="3"
          y="42"
          width="62"
          height="14"
          rx="7"
          className="fill-white stroke-neutral-200"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}
