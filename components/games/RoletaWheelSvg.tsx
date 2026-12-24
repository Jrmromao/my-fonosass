const WHEEL_SIZE = 400;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = 186;
const PEG_RADIUS = 193;
const LABEL_CENTER_RADIUS = 112;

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

interface RoletaWheelSvgProps {
  words: string[];
}

/** Roda estática (aro, pinos, fatias e palavras centralizadas). */
export default function RoletaWheelSvg({ words }: RoletaWheelSvgProps) {
  const span = words.length > 0 ? 360 / words.length : 0;
  const labelFontSize = Math.min(21, Math.max(15, 10 + span * 0.3));

  return (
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

        return (
          <g
            key={`label-${word}`}
            transform={`rotate(${angle} ${WHEEL_CENTER} ${WHEEL_CENTER})`}
          >
            <text
              x={WHEEL_CENTER}
              y={WHEEL_CENTER - LABEL_CENTER_RADIUS}
              transform={`rotate(${isLeftSide ? 90 : -90} ${WHEEL_CENTER} ${WHEEL_CENTER - LABEL_CENTER_RADIUS})`}
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-violet-950 font-display font-bold"
              style={{ fontSize: labelFontSize }}
            >
              {word}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
