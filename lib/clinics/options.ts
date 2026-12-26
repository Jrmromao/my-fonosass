/** Limits and constants for clinics (docs/specs/clinicas). Safe for client code. */

export const CLINIC_LIMITS = {
  name: 80,
  street: 120,
  number: 10,
  complement: 60,
  neighborhood: 60,
  hours: 120,
  /** Short intro under the cover; the long text goes in "Nossa história". */
  bio: 280,
  rejectionReason: 300,
} as const;

/**
 * First message of the clinic page's WhatsApp buttons. The page is the
 * clinic's own site: no "perfil" and no Almanaque da Fala in it.
 */
export const CLINIC_WHATSAPP_GREETING =
  'Olá, vi a página da clínica e gostaria de saber mais sobre o atendimento.';

/** The same, asking for a team member (team popup on the clinic page). */
export function clinicMemberGreeting(memberName: string): string {
  return `Olá, vi a página da clínica e gostaria de agendar com ${memberName.trim()}.`;
}

/**
 * Page title: "<name> em <place>" when the name already says
 * fonoaudiologia ("Talk Fonoaudiologia em Agronômica/SC"), otherwise
 * "<name>, fonoaudiologia em <place>".
 */
export function clinicPageTitle(name: string, place: string): string {
  const plain = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return /fonoaudiolog|\bfono\b/.test(plain)
    ? `${name} em ${place}`
    : `${name}, fonoaudiologia em ${place}`;
}

export const INVITE_LIMITS = {
  emailMax: 254,
  /** Days an invitation link stays valid. */
  expiresInDays: 14,
  /** Invitations (new + resent) per clinic per hour. */
  perHour: 20,
} as const;

/** A professional can be on at most this many clinic teams (R4). */
export const MAX_CLINICS_PER_PROFESSIONAL = 5;

/** Access kept after the clinic stops paying (R4c). */
export const GRACE_DAYS = 14;

/** Reminder sent this many days before clinic access ends (R4d). */
export const REMINDER_DAYS_BEFORE = 3;

export const DEFAULT_SEAT_LIMIT = 5;

export const DAY_MS = 86_400_000;
