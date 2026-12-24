/** Founder details shown on the landing page and pricing trust line. */
export const FOUNDER = {
  name: 'Eliane Mota',
  role: 'Fonoaudióloga clínica, atendimento infantil',
  photo: '/images/eliane_head.png',
  crfa: 'CRFa 3-10032',
} as const;

// Graduated 16 years before Dec 2026. Stored as a year (not "16") so the
// text keeps aging correctly.
export const FOUNDER_GRADUATION_YEAR = 2010;

export const FOUNDER_SPECIALTIES =
  'fala, linguagem, autismo e transtornos motores de fala';

/** "Formada há N anos" for the founder profile. */
export function founderExperience(now: Date = new Date()): string {
  const years = Math.max(0, now.getFullYear() - FOUNDER_GRADUATION_YEAR);
  return `Formada há ${years} ${years === 1 ? 'ano' : 'anos'}`;
}

export const FOUNDER_TRAINING = 'formação em ABA';

/** Bio paragraph for the "Quem cria os materiais" section. */
export function founderBio(
  name: string,
  crfa: string,
  now: Date = new Date()
): string {
  const experience = founderExperience(now).toLowerCase();
  return `O Almanaque da Fala nasceu da vivência clínica de ${name}, fonoaudióloga ${experience} (${crfa}). Especialista em ${FOUNDER_SPECIALTIES}, com ${FOUNDER_TRAINING}.`;
}
