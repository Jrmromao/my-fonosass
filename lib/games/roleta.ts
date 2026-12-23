/**
 * Escolhe o próximo índice de uma lista, evitando repetir o anterior
 * quando há mais de uma opção. `random` é injetável para testes.
 */
export function pickNextIndex(
  length: number,
  previous: number | null,
  random: () => number = Math.random
): number {
  if (length <= 0) return -1;
  if (length === 1) return 0;

  const base = Math.floor(random() * length);
  if (previous === null || base !== previous) return base;

  return (previous + 1) % length;
}

export interface WheelSpinResult {
  rotation: number;
  targetIndex: number;
}

const FULL_TURNS_BASE = 5;
const JITTER_RATIO = 0.55;

/**
 * Calcula a rotação final (em graus) para a roleta visual parar no segmento
 * sorteado. O ponteiro fica no topo (ângulo 0) e o segmento `i` tem centro em
 * `i * (360 / count) + (360 / count) / 2`, medido no sentido horário.
 */
export function computeWheelRotation(params: {
  count: number;
  previousIndex: number | null;
  currentRotation: number;
  random?: () => number;
}): WheelSpinResult {
  const {
    count,
    previousIndex,
    currentRotation,
    random = Math.random,
  } = params;

  if (count <= 0) {
    return { rotation: currentRotation, targetIndex: -1 };
  }

  const targetIndex = pickNextIndex(count, previousIndex, random);
  const span = 360 / count;
  const centerAngle = targetIndex * span + span / 2;
  const jitter = (random() - 0.5) * span * JITTER_RATIO;
  const desiredMod = ((-(centerAngle + jitter) % 360) + 360) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  const delta = (desiredMod - currentMod + 360) % 360;
  const turns = FULL_TURNS_BASE + Math.floor(random() * 2);
  const rotation = currentRotation + turns * 360 + delta;

  return { rotation, targetIndex };
}

/**
 * Índice do segmento que está sob o ponteiro (topo) para uma rotação.
 */
export function segmentIndexAtPointer(rotation: number, count: number): number {
  if (count <= 0) return -1;
  const span = 360 / count;
  const normalized = ((-rotation % 360) + 360) % 360;
  return Math.min(count - 1, Math.floor(normalized / span));
}

/**
 * Quantos limites de segmento passaram pelo ponteiro entre duas rotações.
 * A rotação cresce no sentido horário, então cada múltiplo de `360 / count`
 * cruzado é um "clique" de pino.
 */
export function countBoundaryCrossings(
  previousRotation: number,
  nextRotation: number,
  count: number
): number {
  if (count <= 0 || nextRotation <= previousRotation) return 0;
  const span = 360 / count;
  return Math.floor(nextRotation / span) - Math.floor(previousRotation / span);
}

/**
 * Curva de easing cúbica (mesma semântica de cubic-bezier(x1, y1, x2, y2))
 * para animar a roleta em requestAnimationFrame e sincronizar o som.
 */
export function createCubicBezierEasing(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): (progress: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDerivativeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  const solveCurveX = (x: number) => {
    let t = x;
    for (let i = 0; i < 8; i += 1) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-6) return t;
      const derivative = sampleDerivativeX(t);
      if (Math.abs(derivative) < 1e-6) break;
      t -= error / derivative;
    }

    let low = 0;
    let high = 1;
    t = x;
    while (low < high) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-6) return t;
      if (x > value) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return t;
  };

  return (progress: number) => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    return sampleY(solveCurveX(progress));
  };
}
