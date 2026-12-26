import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

/**
 * End-to-end tests of the main flows (yarn test:e2e). In CI they run against
 * a local production build (E2E_BASE_URL=http://localhost:3000) and a
 * throwaway Postgres; by hand they default to read-only checks on UAT.
 * See __tests__/e2e-uat/env.ts.
 */
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const local = process.env.E2E_BASE_URL?.startsWith('http://localhost:');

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
  // Local mode: start the built app (yarn build first).
  webServer: local
    ? {
        command: `yarn start -p ${new URL(process.env.E2E_BASE_URL!).port}`,
        url: process.env.E2E_BASE_URL,
        reuseExistingServer: false,
        timeout: 120_000,
        stdout: 'ignore',
        stderr: 'pipe',
      }
    : undefined,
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
