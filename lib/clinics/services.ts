import { AGE_GROUPS, SPECIALTIES } from '@/lib/public-profile/options';

/**
 * "Atendimentos" of a clinic page (docs/specs/clinica-site, D3): closed
 * catalogue, stored as ids in Clinic.services. Today the same areas and
 * labels as the profile specialties (reviewed for CFFa); kept separate from
 * the ProfileSpecialty enum so other practices can extend it without a
 * database enum migration. Safe for client code.
 */
/**
 * One neutral line per service, written by us (not by the clinic): it tells
 * families what the area covers without promises of results (CFFa rules on
 * advertising). Every service id must have one (unit test).
 */
const SERVICE_DESCRIPTIONS: Record<string, string> = {
  LINGUAGEM: 'Atraso para começar a falar, vocabulário e construção de frases.',
  FALA: 'Trocas, omissões e distorções de sons na fala.',
  MOTRICIDADE_OROFACIAL:
    'Respiração, mastigação, deglutição e postura de lábios e língua.',
  VOZ: 'Rouquidão, cansaço ao falar e cuidados com a voz.',
  AUDIOLOGIA: 'Avaliação da audição e acompanhamento auditivo.',
  DISFAGIA: 'Dificuldade para engolir alimentos, líquidos ou saliva.',
  FLUENCIA: 'Gagueira e outras alterações no ritmo da fala.',
  APRENDIZAGEM: 'Dificuldades de leitura, escrita e aprendizagem escolar.',
  TEA: 'Comunicação e linguagem de pessoas no espectro autista.',
  NEUROLOGIA: 'Comunicação e deglutição após AVC e em condições neurológicas.',
};

export const CLINIC_SERVICES = SPECIALTIES.map((s) => ({
  id: s.value as string,
  label: s.label,
  description: SERVICE_DESCRIPTIONS[s.value] ?? '',
}));

export const CLINIC_SERVICE_IDS = CLINIC_SERVICES.map((s) => s.id) as [
  string,
  ...string[],
];

export const MAX_CLINIC_SERVICES = 10;

export function serviceLabel(id: string): string | null {
  return CLINIC_SERVICES.find((s) => s.id === id)?.label ?? null;
}

/** Label and description of a service id, or null when unknown. */
export function serviceInfo(
  id: string
): { label: string; description: string } | null {
  const s = CLINIC_SERVICES.find((x) => x.id === id);
  return s ? { label: s.label, description: s.description } : null;
}

// ------------------------------------------------- age groups (who it serves)

/** Same closed list and labels as the profile (AGE_GROUPS). */
export const CLINIC_AGE_GROUPS = AGE_GROUPS.map((g) => ({
  id: g.value as string,
  label: g.label,
}));

export const CLINIC_AGE_GROUP_IDS = CLINIC_AGE_GROUPS.map((g) => g.id) as [
  string,
  ...string[],
];

/** Known ids only, in list order. */
export function knownAgeGroups(
  ids: readonly string[] | null | undefined
): string[] {
  const list = ids ?? [];
  return CLINIC_AGE_GROUPS.filter((g) => list.includes(g.id)).map((g) => g.id);
}

/** ["CRIANCAS","ADULTOS"] -> "crianças e adultos" (for the hero line). */
export function ageGroupsPhrase(ids: readonly string[]): string {
  const labels = knownAgeGroups(ids).map((id) =>
    CLINIC_AGE_GROUPS.find((g) => g.id === id)!.label.toLowerCase()
  );
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} e ${labels[labels.length - 1]}`;
}

/** Known ids only, in catalogue order (drops anything stale or missing). */
export function knownServices(
  ids: readonly string[] | null | undefined
): string[] {
  const list = ids ?? [];
  return CLINIC_SERVICES.filter((s) => list.includes(s.id)).map((s) => s.id);
}
