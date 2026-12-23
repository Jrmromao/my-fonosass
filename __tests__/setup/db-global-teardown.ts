import './db-global-setup';

// jest.config.db.js globalTeardown: stop the container from globalSetup.
export default async function globalTeardown(): Promise<void> {
  await globalThis.__TEST_DATABASE__?.stop();
}
