/**
 * "Estrutura" of the clinic (docs/specs/clinica-site, R6): closed list shown
 * as badges on the "Sobre" tab. Ids stored in Clinic.amenities. No health
 * plans or prices (CFFa advertising rules). Safe for client code.
 */
export const CLINIC_AMENITIES = [
  { id: 'ACESSIVEL', label: 'Acessível para cadeira de rodas' },
  { id: 'ESTACIONAMENTO', label: 'Estacionamento' },
  { id: 'SALA_INFANTIL', label: 'Sala de espera infantil' },
  { id: 'ONLINE', label: 'Atendimento online' },
  { id: 'DOMICILIAR', label: 'Atendimento domiciliar' },
] as const;

export const CLINIC_AMENITY_IDS = CLINIC_AMENITIES.map((a) => a.id) as [
  string,
  ...string[],
];

export function amenityLabel(id: string): string | null {
  return CLINIC_AMENITIES.find((a) => a.id === id)?.label ?? null;
}

/** Known ids only, in list order. */
export function knownAmenities(
  ids: readonly string[] | null | undefined
): string[] {
  const list = ids ?? [];
  return CLINIC_AMENITIES.filter((a) => list.includes(a.id)).map((a) => a.id);
}

export const MAX_CLINIC_PHOTOS = 4;
export const STORY_MAX = 1500;
