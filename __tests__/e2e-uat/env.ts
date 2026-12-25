/**
 * Targets and test identity of the end-to-end suite. Two modes:
 * - local (CI): E2E_BASE_URL=http://localhost:3000, a throwaway Postgres that
 *   global-setup seeds; all tests run.
 * - UAT (yarn test:e2e by hand, the default): read-only clinic page and short
 *   link tests; nothing is written, no secrets needed.
 */
export const BASE_URL = (
  process.env.E2E_BASE_URL ?? 'https://uat.almanaquedafala.com.br'
).replace(/\/+$/, '');

const url = new URL(BASE_URL);
export const IS_LOCAL = url.hostname === 'localhost';

/** Locally 127.0.0.1 plays the short domain (NEXT_PUBLIC_SHORT_DOMAIN). */
export const SHORT_URL = (
  process.env.E2E_SHORT_URL ??
  (IS_LOCAL ? `http://127.0.0.1:${url.port}` : 'https://uat.almq.link')
).replace(/\/+$/, '');

/** A published clinic with at least one team member. */
export const CLINIC_HANDLE =
  process.env.E2E_CLINIC_HANDLE ??
  (IS_LOCAL ? 'clinica.e2e' : 'talkfonoaudiologia');

/** "+clerk_test" addresses are test accounts in a Clerk development instance. */
export const TEST_EMAIL = 'e2e+clerk_test@example.com';
export const TEST_HANDLE = 'teste.e2e';

/** The setup writes data: only into a local database, with test keys. */
export function assertThrowawayDatabase(): void {
  const database = process.env.DATABASE_URL;
  const host = database ? new URL(database).hostname : '';
  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error('Recusado: DATABASE_URL precisa ser um banco local.');
  }
  if (!process.env.CLERK_SECRET_KEY?.startsWith('sk_test_')) {
    throw new Error('Recusado: é preciso uma instância de teste do Clerk.');
  }
}
