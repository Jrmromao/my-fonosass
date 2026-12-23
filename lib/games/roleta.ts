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
