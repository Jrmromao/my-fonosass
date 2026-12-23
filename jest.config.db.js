const nextJest = require('next/jest');

const createJestConfig = nextJest({ dir: './' });

const customJestConfig = {
  // Fresh Postgres 17 + `prisma migrate deploy` + drift check, once per run
  // (__tests__/setup/test-database.ts). Never `db push`.
  globalSetup: '<rootDir>/__tests__/setup/db-global-setup.ts',
  globalTeardown: '<rootDir>/__tests__/setup/db-global-teardown.ts',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.db.js'],
  testEnvironment: 'node',
  testMatch: ['**/__tests__/integration/**/*.docker.test.ts'],
  testTimeout: 30000,
  maxWorkers: 1,
  verbose: true,
  roots: ['<rootDir>/__tests__/integration'],
  automock: false,
  // Same alias as tsconfig / jest.config.js, so tests can import route handlers.
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
  modulePathIgnorePatterns: ['<rootDir>/__mocks__'],
};

module.exports = createJestConfig(customJestConfig);
