import { SPECIALTIES } from '@/lib/public-profile/options';

/**
 * "Atendimentos" of a clinic page (docs/specs/clinica-site, D3): closed
 * catalogue, stored as ids in Clinic.services. Today the same areas and
 * labels as the profile specialties (reviewed for CFFa); kept separate from
 * the ProfileSpecialty enum so other practices can extend it without a
 * database enum migration. Safe for client code.
 */
export const CLINIC_SERVICES = SPECIALTIES.map((s) => ({
  id: s.value as string,
  label: s.label,
}));

export const CLINIC_SERVICE_IDS = CLINIC_SERVICES.map((s) => s.id) as [
  string,
  ...string[],
];

export const MAX_CLINIC_SERVICES = 10;

export function serviceLabel(id: string): string | null {
  return CLINIC_SERVICES.find((s) => s.id === id)?.label ?? null;
}

/** Known ids only, in catalogue order (drops anything stale or missing). */
export function knownServices(
  ids: readonly string[] | null | undefined
): string[] {
  const list = ids ?? [];
  return CLINIC_SERVICES.filter((s) => list.includes(s.id)).map((s) => s.id);
}
