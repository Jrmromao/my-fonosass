/**
 * Christmas decoration window: 1 Dec through 6 Jan (inclusive), so it turns
 * itself on and off with no manual change. Set NEXT_PUBLIC_XMAS=0 to force it
 * off, or NEXT_PUBLIC_XMAS=1 to force it on (e.g. to preview in July).
 */
export function isChristmasSeason(
  now: Date = new Date(),
  override: string | undefined = process.env.NEXT_PUBLIC_XMAS
): boolean {
  if (override === '1') return true;
  if (override === '0') return false;
  const month = now.getMonth(); // 0 = January
  return month === 11 || (month === 0 && now.getDate() <= 6);
}
