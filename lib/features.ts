/**
 * Feature flags, read from env. NEXT_PUBLIC_ so the same flag works in server
 * and client code (the value is inlined at build time; not a secret).
 */

/** Public profile, city pages and "Para a família" sheet (docs/specs/perfil-publico). */
export function isPublicProfileEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED === 'true';
}
