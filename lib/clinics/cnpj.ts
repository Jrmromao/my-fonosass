/**
 * CNPJ with check digits. Safe for client code.
 *
 * Accepts the classic numeric format and the alphanumeric one issued since
 * July 2026 (IN RFB 2.229/2024): the first 12 characters may be 0-9 or A-Z,
 * the last 2 are numeric check digits. Each character counts as its ASCII
 * code minus 48, so digits keep their usual value.
 *
 * "12.345.678/0001-95" -> "12345678000195"; "12.ABC.345/01DE-35" ->
 * "12ABC34501DE35"; null when invalid.
 */
export function normalizeCnpj(input: string): string | null {
  const value = input.replace(/[.\-/\s]/g, '').toUpperCase();
  if (!/^[0-9A-Z]{12}\d{2}$/.test(value)) return null;
  if (/^(.)\1{13}$/.test(value)) return null; // 00000000000000 etc.
  const check = (base: string): number => {
    let weight = base.length - 7;
    let sum = 0;
    for (const char of base) {
      sum += (char.charCodeAt(0) - 48) * weight;
      weight = weight === 2 ? 9 : weight - 1;
    }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const base = value.slice(0, 12);
  const first = check(base);
  const second = check(base + first);
  return value.endsWith(`${first}${second}`) ? value : null;
}

/** "12345678000195" -> "12.345.678/0001-95". */
export function formatCnpj(value: string): string {
  return value.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
}
