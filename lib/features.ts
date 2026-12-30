/**
 * Feature flags, read from env. NEXT_PUBLIC_ so the same flag works in server
 * and client code (the value is inlined at build time; not a secret).
 */

/** Public profile, city pages and "Para a família" sheet (docs/specs/perfil-publico). */
export function isPublicProfileEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED === 'true';
}

/** Clinics with a team on the public profile (docs/specs/clinicas). Needs the public profile too. */
export function isClinicsEnabled(): boolean {
  return (
    isPublicProfileEnabled() &&
    process.env.NEXT_PUBLIC_CLINICS_ENABLED === 'true'
  );
}

/**
 * Whether subscribers may register a clinic. Off by default: clinics start
 * with our own, registered by an admin (docs/specs/clinicas, R13).
 */
export function isClinicRegistrationOpen(): boolean {
  return process.env.NEXT_PUBLIC_CLINICS_OPEN === 'true';
}

/** "Histórico" screens (docs/specs/historico-conta). Events are recorded either way. */
export function isAccountHistoryEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ACCOUNT_HISTORY_ENABLED === 'true';
}

/** Shareable activity kits (docs/specs/kits-compartilhaveis). */
export function isKitsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_KITS_ENABLED === 'true';
}
