/**
 * CRFa registration as "<região>-<número>[-<dígito>]", e.g. "3-11387" or
 * "2-9610-7". Accepts what people usually type ("CRFa 3-11387",
 * "Crefono 3 11387", "3/11387") and returns the normalized form, or null.
 *
 * The council has regions 1 to 9; numbers have 3 to 6 digits. This checks the
 * shape only, not that the registration exists (out of scope, see the spec).
 */
export function normalizeCrfa(input: string): string | null {
  const cleaned = input
    .trim()
    .replace(/^(crfa|crefono|crf)\s*[-:]?\s*/i, '')
    .replace(/[./\s]+/g, '-')
    .replace(/-+/g, '-');
  const match = /^([1-9])-(\d{3,6})(?:-(\d))?$/.exec(cleaned);
  if (!match) return null;
  const [, region, number, digit] = match;
  return digit ? `${region}-${number}-${digit}` : `${region}-${number}`;
}
