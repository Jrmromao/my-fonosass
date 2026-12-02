/**
 * @jest-environment node
 */
import {
  CSRFProtection,
  getCsrfSecret,
  validateCSRF,
} from '@/lib/security/csrf';

// lib/security/csrf.ts: signed tokens checked on every mutating route that
// uses SecurityMiddleware with requireCSRF.

const SECRET = 'a'.repeat(64);
const env = process.env as Record<string, string | undefined>;
const saved = { secret: env.CSRF_SECRET_KEY, vercel: env.VERCEL_ENV };

const decode = (token: string) =>
  Buffer.from(token, 'base64').toString('utf-8').split(':');
const encode = (parts: string[]) =>
  Buffer.from(parts.join(':')).toString('base64');

beforeEach(() => {
  env.CSRF_SECRET_KEY = SECRET;
  delete env.VERCEL_ENV;
  jest.useRealTimers();
});

afterAll(() => {
  env.CSRF_SECRET_KEY = saved.secret;
  env.VERCEL_ENV = saved.vercel;
});

describe('getCsrfSecret', () => {
  it('uses CSRF_SECRET_KEY when set', () => {
    expect(getCsrfSecret()).toBe(SECRET);
  });

  it.each(['production', 'preview'])(
    'refuses to run in a %s deployment without the secret',
    (vercelEnv) => {
      delete env.CSRF_SECRET_KEY;
      env.VERCEL_ENV = vercelEnv;
      expect(() => getCsrfSecret()).toThrow('CSRF_SECRET_KEY is not set');
    }
  );

  it('refuses a short secret in a deployment', () => {
    env.CSRF_SECRET_KEY = 'short';
    env.VERCEL_ENV = 'production';
    expect(() => getCsrfSecret()).toThrow(/too short/);
  });

  it('falls back to a dev-only secret locally and in tests', () => {
    delete env.CSRF_SECRET_KEY;
    expect(getCsrfSecret()).toMatch(/^dev-only/);
    env.VERCEL_ENV = 'development';
    expect(getCsrfSecret()).toMatch(/^dev-only/);
  });
});

describe('CSRFProtection tokens', () => {
  it('validates a token it generated', () => {
    expect(CSRFProtection.validateToken(CSRFProtection.generateToken())).toBe(
      true
    );
  });

  it('rejects a tampered signature, random part or timestamp', () => {
    const [random, ts, sig] = decode(CSRFProtection.generateToken());
    const flip = (s: string) => (s[0] === 'a' ? 'b' : 'a') + s.slice(1);
    expect(CSRFProtection.validateToken(encode([random, ts, flip(sig)]))).toBe(
      false
    );
    expect(CSRFProtection.validateToken(encode([flip(random), ts, sig]))).toBe(
      false
    );
    expect(
      CSRFProtection.validateToken(
        encode([random, String(Number(ts) - 1), sig])
      )
    ).toBe(false);
  });

  it('rejects a token signed with another secret (rotation)', () => {
    const token = CSRFProtection.generateToken();
    env.CSRF_SECRET_KEY = 'b'.repeat(64);
    expect(CSRFProtection.validateToken(token)).toBe(false);
  });

  it('expires tokens after an hour', () => {
    jest.useFakeTimers({ now: new Date('2026-12-02T10:00:00Z') });
    const token = CSRFProtection.generateToken();
    jest.setSystemTime(new Date('2026-12-02T10:59:00Z'));
    expect(CSRFProtection.validateToken(token)).toBe(true);
    jest.setSystemTime(new Date('2026-12-02T11:00:01Z'));
    expect(CSRFProtection.validateToken(token)).toBe(false);
  });

  it('rejects tokens from the future beyond clock skew', () => {
    jest.useFakeTimers({ now: new Date('2026-12-02T10:10:00Z') });
    const future = CSRFProtection.generateToken();
    jest.setSystemTime(new Date('2026-12-02T10:00:00Z'));
    expect(CSRFProtection.validateToken(future)).toBe(false);
  });

  it('rejects malformed tokens and non-numeric timestamps', () => {
    const [random, , sig] = decode(CSRFProtection.generateToken());
    expect(CSRFProtection.validateToken(encode([random, 'abc', sig]))).toBe(
      false
    );
    expect(CSRFProtection.validateToken(encode([random, sig]))).toBe(false);
    expect(CSRFProtection.validateToken('%%%not-base64')).toBe(false);
    expect(CSRFProtection.validateToken('')).toBe(false);
  });

  it('in a deployment without the secret: no token, and nothing validates', () => {
    const token = CSRFProtection.generateToken();
    delete env.CSRF_SECRET_KEY;
    env.VERCEL_ENV = 'production';
    expect(() => CSRFProtection.generateToken()).toThrow();
    expect(CSRFProtection.validateToken(token)).toBe(false);
  });
});

describe('validateCSRF', () => {
  const req = (headers: Record<string, string>) =>
    new Request('http://localhost/api/x', { method: 'POST', headers }) as never;

  it('reads the token from the x-csrf-token header', () => {
    expect(
      validateCSRF(req({ 'x-csrf-token': CSRFProtection.generateToken() }))
    ).toBe(true);
  });

  it('rejects a missing or invalid header', () => {
    expect(validateCSRF(req({}))).toBe(false);
    expect(validateCSRF(req({ 'x-csrf-token': 'nope' }))).toBe(false);
  });

  it('does not accept form-encoded bodies as a token source', () => {
    expect(
      validateCSRF(req({ 'content-type': 'application/x-www-form-urlencoded' }))
    ).toBe(false);
  });
});
