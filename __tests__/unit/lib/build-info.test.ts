/**
 * @jest-environment node
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

jest.mock('server-only', () => ({}));

import { currentCommit } from '@/lib/release/buildInfo';

describe('currentCommit', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    delete process.env.VERCEL_GIT_COMMIT_SHA;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it('uses the Vercel commit, shortened to 7 characters', () => {
    process.env.VERCEL_GIT_COMMIT_SHA =
      '2e133c2a1b9d4e0f8a7b6c5d4e3f2a1b0c9d8e7f';
    expect(currentCommit()).toBe('2e133c2');
  });

  it('is null in production when Vercel did not provide a commit', () => {
    (process.env as Record<string, string>).NODE_ENV = 'production';
    expect(currentCommit()).toBeNull();
  });
});
