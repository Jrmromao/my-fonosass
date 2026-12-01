import { startTestDatabase, type TestDatabase } from './test-database';

// jest.config.db.js globalSetup: one migrated Postgres for the whole run.
// Test workers inherit DATABASE_URL/DIRECT_URL from this process.

declare global {
  // eslint-disable-next-line no-var -- read by db-global-teardown.ts
  var __TEST_DATABASE__: TestDatabase | undefined;
}

export default async function globalSetup(): Promise<void> {
  const db = await startTestDatabase();
  process.env.DATABASE_URL = db.url;
  process.env.DIRECT_URL = db.url;
  globalThis.__TEST_DATABASE__ = db;
}
