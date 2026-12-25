import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

/**
 * End-to-end tests of the main flows against the UAT site (yarn test:e2e:uat).
 * Uses .env (preview database and Clerk development instance); the guard in
 * __tests__/e2e-uat/env.ts refuses production.
 */
if (fs.existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  testDir: './__tests__/e2e-uat',
  // One worker: the signed-in flow changes one test profile.
  workers: 1,
  retries: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: 'test-results/uat',
  globalSetup: './__tests__/e2e-uat/global-setup.ts',
  use: {
    locale: 'pt-BR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'] },
      testMatch: /public\.spec\.ts/,
    },
  ],
});
