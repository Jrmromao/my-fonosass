/** Targets and test identity of the UAT end-to-end suite. */
export const BASE_URL = (
  process.env.E2E_BASE_URL ?? 'https://uat.almanaquedafala.com.br'
).replace(/\/+$/, '');

export const SHORT_URL = (
  process.env.E2E_SHORT_URL ?? 'https://uat.almq.link'
).replace(/\/+$/, '');

/** A published clinic on UAT with at least one team member. */
export const CLINIC_HANDLE =
  process.env.E2E_CLINIC_HANDLE ?? 'talkfonoaudiologia';

/** "+clerk_test" addresses are test accounts in a Clerk development instance. */
export const TEST_EMAIL = 'e2e+clerk_test@example.com';
export const TEST_HANDLE = 'teste.e2e';

const PROD_DB_REF = 'yqpdyffgqqxanmyaclrd';

/** Never against production: the tests write data. */
export function assertNotProduction(): void {
  const host = new URL(BASE_URL).hostname;
  if (!(host === 'localhost' || host.startsWith('uat.'))) {
    throw new Error(`Recusado: ${host} não é UAT nem localhost.`);
  }
  const database = process.env.DATABASE_URL ?? '';
  if (!database || database.includes(PROD_DB_REF)) {
    throw new Error('Recusado: DATABASE_URL vazio ou aponta para produção.');
  }
  if (!process.env.CLERK_SECRET_KEY?.startsWith('sk_test_')) {
    throw new Error('Recusado: é preciso uma instância de teste do Clerk.');
  }
}
