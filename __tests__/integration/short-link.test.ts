/**
 * @jest-environment node
 *
 * Short link redirect (docs/specs/encurtador-perfil, R1-R3): the real route
 * handler app/s/[slug] with the real helpers and the real (in-memory) rate
 * limiter. The resolution and counting service is mocked here; its database
 * behaviour (visibility of profiles and clinics, counts, cascades) is in
 * short-link.docker.test.ts. `after()` callbacks are collected and run by
 * the test, like Next.js does once the response went out.
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

const pendingAfter: (() => Promise<void>)[] = [];
jest.mock('next/server', () => ({
  after: (fn: () => Promise<void>) => {
    pendingAfter.push(fn);
  },
}));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const mockLive = jest.fn(async (_handle: string) => true);
const mockRecord = jest.fn(async (_handle: string, _source: string) => {});
jest.mock('@/lib/public-profile/shortLinkService', () => ({
  isHandleLinkLive: (h: string) => mockLive(h),
  recordHandleClick: (h: string, s: string) => mockRecord(h, s),
}));

import { SITE_URL } from '@/lib/public-profile/ownerView';

const INSTAGRAM_APP =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.0 (iPhone14,2; iOS 17_0; pt_BR)';
const CHROME =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

let ipCounter = 0;

async function open(
  slug: string,
  {
    method = 'GET',
    host = 'almq.link',
    query = '',
    userAgent = CHROME,
    referer,
    ip,
  }: {
    method?: string;
    host?: string;
    query?: string;
    userAgent?: string;
    referer?: string;
    ip?: string;
  } = {}
): Promise<Response> {
  const mod = await import('@/app/s/[slug]/route');
  const handler = (mod as unknown as Record<string, unknown>)[method] as (
    req: unknown,
    ctx: unknown
  ) => Promise<Response> | Response;
  const headers: Record<string, string> = {
    host,
    'user-agent': userAgent,
    // A fresh IP per call unless a test pins one (the count limit is per IP).
    'x-real-ip': ip ?? `10.0.0.${++ipCounter % 250}`,
  };
  if (referer) headers.referer = referer;
  return handler(
    new Request(`https://${host}/s/${slug}${query}`, { method, headers }),
    { params: Promise.resolve({ slug }) }
  );
}

async function flushAfter(): Promise<void> {
  while (pendingAfter.length) await pendingAfter.shift()!();
}

beforeEach(() => {
  jest.clearAllMocks();
  pendingAfter.length = 0;
  process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
  mockLive.mockResolvedValue(true);
  mockRecord.mockResolvedValue(undefined);
});

afterEach(() => {
  delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
});

describe('GET /@<handle> on the short domain', () => {
  it('should 302 to the page on the main site with the query, no-store and noindex (R1, R2)', async () => {
    const res = await open('ana.souza', {
      query: '?utm_source=instagram&utm_campaign=bio',
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(
      `${SITE_URL}/@ana.souza?utm_source=instagram&utm_campaign=bio`
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(mockLive).toHaveBeenCalledWith('ana.souza');
  });

  it('should build the destination only from the handle (no open redirect)', async () => {
    const res = await open('ana.souza', {
      query: '?next=https://evil.example&url=//evil.example',
    });
    expect(
      res.headers.get('location')!.startsWith(`${SITE_URL}/@ana.souza?`)
    ).toBe(true);
  });

  it('should accept a handle typed in capitals and send the canonical one', async () => {
    const res = await open('Ana.Souza');
    expect(res.headers.get('location')).toBe(`${SITE_URL}/@ana.souza`);
    expect(mockLive).toHaveBeenCalledWith('ana.souza');
  });

  it('should answer one uniform 404 for a handle that is not public (R1)', async () => {
    mockLive.mockResolvedValue(false);
    const res = await open('ninguem');
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(res.headers.get('location')).toBeNull();
    await flushAfter();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  it('should 404 on any other host and with no short domain configured (R2, R6)', async () => {
    expect(
      (await open('ana.souza', { host: 'www.almanaquedafala.com.br' })).status
    ).toBe(404);
    delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
    expect((await open('ana.souza')).status).toBe(404);
    expect(mockLive).not.toHaveBeenCalled();
  });

  it('should 404 a malformed escape without querying', async () => {
    expect((await open('%E0%A4%A')).status).toBe(404);
    expect(mockLive).not.toHaveBeenCalled();
  });

  it('should answer 503 (not a 404) when the database is down', async () => {
    mockLive.mockRejectedValueOnce(new Error('db down'));
    expect((await open('ana.souza')).status).toBe(503);
  });

  it('should refuse other methods with 405 (R2)', async () => {
    const res = await open('ana.souza', { method: 'POST' });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, HEAD');
  });
});

describe('click counting (R3)', () => {
  it('should count a click after the response, with utm_source as the source', async () => {
    const res = await open('ana.souza', {
      query: '?utm_source=Instagram_Bio!',
      referer: 'https://l.instagram.com/?u=x',
    });
    expect(res.status).toBe(302);
    expect(mockRecord).not.toHaveBeenCalled(); // not before the response
    await flushAfter();
    expect(mockRecord).toHaveBeenCalledWith('ana.souza', 'instagram_bio');
  });

  it('should fall back to the normalized Referer host, then to direct', async () => {
    await open('ana.souza', { referer: 'https://l.instagram.com/?u=abc' });
    await open('ana.souza', {
      referer: 'https://www.Google.com/search?q=fono',
    });
    await open('ana.souza');
    await flushAfter();
    expect(mockRecord.mock.calls.map((c) => c[1])).toEqual([
      'instagram.com',
      'google.com',
      '',
    ]);
  });

  it('should count the Instagram in-app browser (people) but not preview robots', async () => {
    await open('ana.souza', { userAgent: INSTAGRAM_APP });
    for (const bot of [
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'WhatsApp/2.23.20.0 A',
      'TelegramBot (like TwitterBot)',
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    ]) {
      const res = await open('ana.souza', { userAgent: bot });
      expect(res.status).toBe(302); // the robot still follows to the OG tags
    }
    await flushAfter();
    expect(mockRecord).toHaveBeenCalledTimes(1);
  });

  it('should answer HEAD like GET without counting', async () => {
    const res = await open('ana.souza', { method: 'HEAD' });
    expect(res.status).toBe(302);
    await flushAfter();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  it('should count at most 30 clicks per IP and handle in 10 minutes, never blocking the redirect', async () => {
    for (let i = 0; i < 35; i++) {
      const res = await open('limite.ip', { ip: '203.0.113.7' });
      expect(res.status).toBe(302);
    }
    // Another handle from the same IP has its own budget.
    await open('outro.handle', { ip: '203.0.113.7' });
    await flushAfter();
    const counted = mockRecord.mock.calls.map((c) => c[0]);
    expect(counted.filter((h) => h === 'limite.ip')).toHaveLength(30);
    expect(counted.filter((h) => h === 'outro.handle')).toHaveLength(1);
  });

  it('should keep the redirect when counting fails', async () => {
    mockRecord.mockRejectedValueOnce(new Error('db down'));
    const res = await open('ana.souza');
    expect(res.status).toBe(302);
    await expect(flushAfter()).resolves.toBeUndefined();
  });
});
