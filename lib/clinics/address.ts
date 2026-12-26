/** Address helpers for clinics. Safe for client code. */

/** "88.801-000" / "88801000" -> "88801000"; null unless 8 digits. */
export function normalizeCep(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  return digits.length === 8 && !/^0{8}$/.test(digits) ? digits : null;
}

/** "88801000" -> "88801-000". */
export function formatCep(digits: string): string {
  return digits.replace(/^(\d{5})(\d{3})$/, '$1-$2');
}

export interface ClinicAddress {
  street: string;
  number: string;
  complement?: string | null;
  neighborhood: string;
  cityName: string;
  uf: string;
  cep: string;
}

/** "Rua X, 120, sala 3 - Centro, Concórdia - SC, 89700-000". */
export function formatAddress(a: ClinicAddress): string {
  const line1 = [a.street, a.number, a.complement].filter(Boolean).join(', ');
  return `${line1} - ${a.neighborhood}, ${a.cityName} - ${a.uf}, ${formatCep(a.cep)}`;
}

/**
 * Google Maps search link (design D6): no API key, no embed, no cookies.
 * The complement is left out because it confuses the geocoder.
 */
export function mapsUrl(a: ClinicAddress): string {
  const query = `${a.street}, ${a.number} - ${a.neighborhood}, ${a.cityName} - ${a.uf}, ${formatCep(a.cep)}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
