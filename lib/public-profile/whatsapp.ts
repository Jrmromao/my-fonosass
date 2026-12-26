/**
 * Brazilian WhatsApp numbers, stored as digits only: DDD + number, without
 * the 55 country code. Mobile: 11 digits with a 9 after the DDD. Landline
 * (WhatsApp Business): 10 digits starting with 2 to 5 after the DDD.
 */
const VALID_DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35,
  37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64,
  65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88,
  89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export function normalizeWhatsapp(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55'))
    digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return null;

  const ddd = Number(digits.slice(0, 2));
  if (!VALID_DDDS.has(ddd)) return null;

  const rest = digits.slice(2);
  if (rest.length === 9 && rest.startsWith('9')) return digits;
  if (rest.length === 8 && /^[2-5]/.test(rest)) return digits;
  return null;
}

/** "(48) 99192-7516" or "(49) 3442-4195". */
export function formatWhatsapp(digits: string): string {
  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  const split = rest.length - 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** wa.me link with a pre-filled message. */
export function whatsappLink(digits: string, message?: string): string {
  const base = `https://wa.me/55${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
