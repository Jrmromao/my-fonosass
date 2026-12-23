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

import { commitsAheadOfTag, currentCommit } from '@/lib/release/buildInfo';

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

describe('commitsAheadOfTag', () => {
  const saved = { ...process.env };
  const fetchMock = jest.fn<(...args: unknown[]) => Promise<unknown>>();

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.VERCEL_GIT_REPO_OWNER = 'acme';
    process.env.VERCEL_GIT_REPO_SLUG = 'app';
    (global as unknown as { fetch: unknown }).fetch = fetchMock;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  const reply = (body: unknown, ok = true) =>
    fetchMock.mockResolvedValue({ ok, json: async () => body });

  it('is 0 when the deploy is exactly the tag', async () => {
    reply({ status: 'identical' });
    expect(await commitsAheadOfTag('v0.1', 'abc')).toBe(0);
  });

  it('returns ahead_by when the deploy is after the tag, and asks the right URL', async () => {
    reply({ status: 'ahead', ahead_by: 3 });
    expect(await commitsAheadOfTag('v0.1', 'abc123')).toBe(3);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/acme/app/compare/v0.1...abc123'
    );
  });

  it('is null when GitHub fails, the status is odd, or the request throws', async () => {
    reply({}, false);
    expect(await commitsAheadOfTag('v0.1', 'abc')).toBeNull();
    reply({ status: 'diverged', ahead_by: 2 });
    expect(await commitsAheadOfTag('v0.1', 'abc')).toBeNull();
    fetchMock.mockRejectedValue(new Error('timeout'));
    expect(await commitsAheadOfTag('v0.1', 'abc')).toBeNull();
  });

  it('is null in production when Vercel did not give the repository', async () => {
    delete process.env.VERCEL_GIT_REPO_OWNER;
    delete process.env.VERCEL_GIT_REPO_SLUG;
    (process.env as Record<string, string>).NODE_ENV = 'production';
    expect(await commitsAheadOfTag('v0.1', 'abc')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
