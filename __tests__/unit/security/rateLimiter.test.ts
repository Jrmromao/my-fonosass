/**
 * @jest-environment node
 */

// lib/security/rateLimiter.ts: per-IP limits for every protected route.
// Memory store when Upstash isn't configured (tests, local), Redis otherwise,
// falling back to memory if Redis fails.

// The global setup replaces next/server; the limiter needs a real-enough
// NextResponse (constructor + headers).
jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), init);
    }
  }
  return { NextResponse, NextRequest: Request };
});

const ipRequest = (ip: string) =>
  new Request('http://localhost/api/x', {
    headers: { 'x-real-ip': ip },
  }) as never;

type Limiter = typeof import('@/lib/security/rateLimiter');

/** Fresh module (fresh limiter state), optionally with Redis configured. */
function loadLimiter(redisMock?: Record<string, jest.Mock>): Limiter {
  let mod: Limiter | undefined;
  jest.isolateModules(() => {
    if (redisMock) {
      process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
      jest.doMock('@upstash/redis', () => ({
        Redis: jest.fn().mockImplementation(() => redisMock),
      }));
    } else {
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
      jest.dontMock('@upstash/redis');
    }
    mod = require('@/lib/security/rateLimiter');
  });
  return mod!;
}

afterEach(() => {
  jest.useRealTimers();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

describe('rate limiter (memory store)', () => {
  it('allows up to the limit per IP, then refuses', async () => {
    const { rateLimiters } = loadLimiter();
    const limiter = rateLimiters.userCreation; // 5 per hour

    for (let i = 1; i <= 5; i++) {
      const result = await limiter.checkAsync(ipRequest('1.1.1.1'));
      expect(result).toMatchObject({
        success: true,
        remaining: 5 - i,
        totalHits: i,
      });
    }
    const blocked = await limiter.checkAsync(ipRequest('1.1.1.1'));
    expect(blocked).toMatchObject({ success: false, remaining: 0 });
  });

  it('counts each IP separately', async () => {
    const { rateLimiters } = loadLimiter();
    for (let i = 0; i < 5; i++) {
      await rateLimiters.userCreation.checkAsync(ipRequest('2.2.2.2'));
    }
    expect(
      (await rateLimiters.userCreation.checkAsync(ipRequest('2.2.2.2'))).success
    ).toBe(false);
    expect(
      (await rateLimiters.userCreation.checkAsync(ipRequest('3.3.3.3'))).success
    ).toBe(true);
  });

  it('counts each limiter separately for the same IP', async () => {
    const { rateLimiters } = loadLimiter();
    for (let i = 0; i < 5; i++) {
      await rateLimiters.userCreation.checkAsync(ipRequest('4.4.4.4'));
    }
    expect(
      (await rateLimiters.general.checkAsync(ipRequest('4.4.4.4'))).success
    ).toBe(true);
  });

  it('starts a new window after the period', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-02T10:00:00Z') });
    const { rateLimiters } = loadLimiter();
    for (let i = 0; i < 5; i++) {
      await rateLimiters.userCreation.checkAsync(ipRequest('5.5.5.5'));
    }
    expect(
      (await rateLimiters.userCreation.checkAsync(ipRequest('5.5.5.5'))).success
    ).toBe(false);

    jest.setSystemTime(new Date('2026-12-02T11:00:01Z'));
    expect(
      (await rateLimiters.userCreation.checkAsync(ipRequest('5.5.5.5'))).success
    ).toBe(true);
  });

  it('reports stats and config for monitoring', async () => {
    const { rateLimiters, getRateLimitStatus } = loadLimiter();
    await rateLimiters.payment.checkAsync(ipRequest('6.6.6.6'));
    await rateLimiters.payment.checkAsync(ipRequest('7.7.7.7'));
    const status = getRateLimitStatus('payment');
    expect(status.stats).toEqual({ totalKeys: 2, totalRequests: 2 });
    expect(status.config.maxRequests).toBe(10);
  });
});

describe('rate limiter (Redis store)', () => {
  it('uses the shared Redis counter with the window as expiry', async () => {
    const redis = {
      incr: jest.fn().mockResolvedValue(1),
      pexpire: jest.fn().mockResolvedValue(1),
      pttl: jest.fn().mockResolvedValue(3_600_000),
    };
    const { rateLimiters } = loadLimiter(redis);
    const result = await rateLimiters.userCreation.checkAsync(
      ipRequest('8.8.8.8')
    );

    expect(redis.incr).toHaveBeenCalledWith('rl:userCreation:8.8.8.8');
    expect(redis.pexpire).toHaveBeenCalledWith(
      'rl:userCreation:8.8.8.8',
      3_600_000
    );
    expect(result).toMatchObject({ success: true, remaining: 4, totalHits: 1 });
  });

  it('refuses above the limit and sets the expiry only once', async () => {
    const redis = {
      incr: jest.fn().mockResolvedValue(6),
      pexpire: jest.fn(),
      pttl: jest.fn().mockResolvedValue(1000),
    };
    const { rateLimiters } = loadLimiter(redis);
    const result = await rateLimiters.userCreation.checkAsync(
      ipRequest('9.9.9.9')
    );
    expect(result).toMatchObject({
      success: false,
      remaining: 0,
      totalHits: 6,
    });
    expect(redis.pexpire).not.toHaveBeenCalled();
  });

  it('falls back to memory when Redis fails (never blocks real users)', async () => {
    const redis = {
      incr: jest.fn().mockRejectedValue(new Error('redis down')),
      pexpire: jest.fn(),
      pttl: jest.fn(),
    };
    const { rateLimiters } = loadLimiter(redis);
    const result = await rateLimiters.userCreation.checkAsync(
      ipRequest('10.0.0.1')
    );
    expect(result).toMatchObject({ success: true, totalHits: 1 });
  });
});

describe('withRateLimit', () => {
  const ok = async () => new (await import('next/server')).NextResponse('ok');

  it('passes through and adds the rate-limit headers', async () => {
    const { withRateLimit } = loadLimiter();
    const handler = withRateLimit('userCreation')(ok as never);
    const res = await handler(ipRequest('11.0.0.1'));
    expect(res.status).toBe(200);
    expect(res.headers.get('X-RateLimit-Limit')).toBe('5');
    expect(res.headers.get('X-RateLimit-Remaining')).toBe('4');
  });

  it('answers 429 with Retry-After when the limit is hit', async () => {
    const { withRateLimit } = loadLimiter();
    const handler = withRateLimit('userCreation')(ok as never);
    for (let i = 0; i < 5; i++) await handler(ipRequest('12.0.0.1'));

    const res = await handler(ipRequest('12.0.0.1'));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(res.headers.get('X-RateLimit-Remaining')).toBe('0');
  });

  it('uses a custom response when given', async () => {
    const { withRateLimit } = loadLimiter();
    const { NextResponse } = await import('next/server');
    const handler = withRateLimit('userCreation', () =>
      NextResponse.json({ success: false, error: 'Calma' }, { status: 429 })
    )(ok as never);
    for (let i = 0; i < 5; i++) await handler(ipRequest('13.0.0.1'));

    const res = await handler(ipRequest('13.0.0.1'));
    expect(await res.json()).toEqual({ success: false, error: 'Calma' });
  });
});
