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
