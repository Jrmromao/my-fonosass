import { afterEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const ENV = { ...process.env };
const load = async (env: Record<string, string | undefined>) => {
  jest.resetModules();
  process.env = { ...ENV, ...env } as NodeJS.ProcessEnv;
  for (const [k, v] of Object.entries(env))
    if (v === undefined) delete process.env[k];
  return import('@/lib/security/hashIp');
};

afterEach(() => {
  process.env = { ...ENV };
});

describe('hashIp', () => {
  it('should return the same value for the same IP and secret', async () => {
    const { hashIp } = await load({ IP_HASH_SECRET: 's1' });
    expect(hashIp('203.0.113.9')).toBe(hashIp('203.0.113.9'));
  });

  it('should return different values for different IPs', async () => {
    const { hashIp } = await load({ IP_HASH_SECRET: 's1' });
    expect(hashIp('203.0.113.9')).not.toBe(hashIp('203.0.113.10'));
    expect(hashIp('2001:db8::1')).not.toBe(hashIp('2001:db8::2'));
  });

  it('should depend on the secret (an unsalted hash could be reversed)', async () => {
    const a = (await load({ IP_HASH_SECRET: 'one' })).hashIp('203.0.113.9');
    const b = (await load({ IP_HASH_SECRET: 'two' })).hashIp('203.0.113.9');
    expect(a).not.toBe(b);
  });

  it('should never contain the raw IP and should carry the h1: prefix', async () => {
    const { hashIp, isHashedIp } = await load({ IP_HASH_SECRET: 's1' });
    const h = hashIp('203.0.113.9') as string;
    expect(h).toMatch(/^h1:[0-9a-f]{32}$/);
    expect(h).not.toContain('203');
    expect(isHashedIp(h)).toBe(true);
  });

  it('should tell raw IPs from hashed values', async () => {
    const { isHashedIp } = await load({ IP_HASH_SECRET: 's1' });
    for (const raw of [
      '203.0.113.9',
      '2001:db8::1',
      '::1',
      'fe80::abcd',
      null,
      undefined,
      '',
    ]) {
      expect(isHashedIp(raw)).toBe(false);
    }
  });

  it.each([null, undefined, '', 'unknown'])(
    'should return null for an unusable IP (%p)',
    async (ip) => {
      const { hashIp } = await load({ IP_HASH_SECRET: 's1' });
      expect(hashIp(ip as string | null | undefined)).toBeNull();
    }
  );

  it('should store nothing (null) in production when the secret is missing', async () => {
    const { hashIp } = await load({
      NODE_ENV: 'production',
      IP_HASH_SECRET: undefined,
    });
    expect(hashIp('203.0.113.9')).toBeNull();
  });

  it('should still work outside production without a secret (dev, tests)', async () => {
    const { hashIp } = await load({
      NODE_ENV: 'test',
      IP_HASH_SECRET: undefined,
    });
    expect(hashIp('203.0.113.9')).toMatch(/^h1:/);
  });
});
