/**
 * Closed lists of the public profile (docs/specs/perfil-publico, D5) with
 * their pt-BR labels. Values must match the Prisma enums ProfileSpecialty,
 * ProfileAgeGroup and ProfileModality. Safe for client code.
 */

export const SPECIALTIES = [
  { value: 'LINGUAGEM', label: 'Linguagem' },
  { value: 'FALA', label: 'Fala' },
  { value: 'MOTRICIDADE_OROFACIAL', label: 'Motricidade orofacial' },
  { value: 'VOZ', label: 'Voz' },
  { value: 'AUDIOLOGIA', label: 'Audiologia' },
  { value: 'DISFAGIA', label: 'Disfagia' },
  { value: 'FLUENCIA', label: 'Fluência' },
  { value: 'APRENDIZAGEM', label: 'Aprendizagem' },
  { value: 'TEA', label: 'TEA' },
  { value: 'NEUROLOGIA', label: 'Neurologia' },
] as const;

export const AGE_GROUPS = [
  { value: 'BEBES', label: 'Bebês' },
  { value: 'CRIANCAS', label: 'Crianças' },
  { value: 'ADOLESCENTES', label: 'Adolescentes' },
  { value: 'ADULTOS', label: 'Adultos' },
  { value: 'IDOSOS', label: 'Idosos' },
] as const;

export const MODALITIES = [
  { value: 'PRESENCIAL', label: 'Presencial' },
  { value: 'ONLINE', label: 'Online' },
  { value: 'DOMICILIO', label: 'Domiciliar' },
] as const;

export type SpecialtyValue = (typeof SPECIALTIES)[number]['value'];
export type AgeGroupValue = (typeof AGE_GROUPS)[number]['value'];
export type ModalityValue = (typeof MODALITIES)[number]['value'];

const values = <T extends { value: string }>(list: readonly T[]) =>
  list.map((o) => o.value) as [T['value'], ...T['value'][]];

export const SPECIALTY_VALUES = values(SPECIALTIES);
export const AGE_GROUP_VALUES = values(AGE_GROUPS);
export const MODALITY_VALUES = values(MODALITIES);

function labeler<T extends { value: string; label: string }>(
  list: readonly T[]
) {
  const map = new Map<string, string>(list.map((o) => [o.value, o.label]));
  return (value: string) => map.get(value) ?? value;
}

export const specialtyLabel = labeler(SPECIALTIES);
export const ageGroupLabel = labeler(AGE_GROUPS);
export const modalityLabel = labeler(MODALITIES);

export const PROFILE_LIMITS = {
  displayName: { min: 2, max: 80 },
  neighborhood: 60,
  bio: 600,
  specialties: 6,
} as const;

/** Minimum published profiles for a city page to be indexed (R5, R8). */
export const CITY_INDEX_MIN_PROFILES = 3;

/** Profiles per page on a city page. */
export const CITY_PAGE_SIZE = 20;

/** Opening message of the "Falar no WhatsApp" button (R4). */
export const WHATSAPP_GREETING =
  'Olá, encontrei seu perfil no Almanaque da Fala e gostaria de saber mais sobre o atendimento.';

/** Short guidance on the "Para a família" sheet (R10). */
export const FAMILY_PAGE_GUIDANCE =
  'Pratique esta atividade em casa por alguns minutos, todos os dias, de forma leve e divertida.';

export const CITY_PAGES_PATH = '/fonoaudiologia';

/** Public URL path of a profile: /@usuario (served by app/fono/[slug]). */
export function profilePath(handle: string): string {
  return `/@${handle}`;
}

export function cityPath(uf: string, citySlug: string): string {
  return `${CITY_PAGES_PATH}/${uf.toLowerCase()}/${citySlug}`;
}
