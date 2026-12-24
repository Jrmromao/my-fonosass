/**
 * URL slug in plain ASCII: "São José dos Pinhais" -> "sao-jose-dos-pinhais".
 * Accents are removed (NFD), anything else that is not a letter or digit
 * becomes a single hyphen.
 */
export function slugify(value: string, maxLength = 80): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}
