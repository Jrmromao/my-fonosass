/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Blog like / view: the visitor's IP is stored pseudonymized, never raw.
// Real route handlers and real lib/security/hashIp.ts; Prisma is mocked.

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), {
        ...init,
        headers: { 'content-type': 'application/json', ...init?.headers },
      });
    }
  }
  return { NextResponse, NextRequest: Request };
});

jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: { general: { checkAsync: async () => ({ success: true }) } },
}));
jest.mock('@/lib/blog-tracking', () => ({
  getTrackedBlogPost: async () => ({ id: 'post_1' }),
  truncate: (v: unknown) => (typeof v === 'string' ? v : null),
}));
jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

type Args = Record<string, any>;
const mockLikeFind = jest.fn<(a: Args) => Promise<unknown>>();
const mockLikeCreate = jest.fn<(a: Args) => Promise<unknown>>();
const mockLikeDelete = jest.fn<(a: Args) => Promise<unknown>>();
const mockViewCreate = jest.fn<(a: Args) => Promise<unknown>>();
const mockPostUpdate = jest.fn<(a: Args) => Promise<unknown>>();
const mockPostFind = jest.fn<(a: Args) => Promise<unknown>>();
jest.mock('@/app/db', () => ({
  prisma: {
    blogLike: {
      findUnique: (a: Args) => mockLikeFind(a),
      create: (a: Args) => mockLikeCreate(a),
      delete: (a: Args) => mockLikeDelete(a),
    },
    blogView: { create: (a: Args) => mockViewCreate(a) },
    blogPost: {
      update: (a: Args) => mockPostUpdate(a),
      findUnique: (a: Args) => mockPostFind(a),
    },
  },
}));

const RAW_IP = '203.0.113.9';
const req = (method: string, body?: unknown) =>
  new Request('http://localhost/api/blog/x', {
    method,
    headers: { 'content-type': 'application/json', 'x-real-ip': RAW_IP },
    body: body ? JSON.stringify(body) : undefined,
  }) as never;
const ctx = { params: Promise.resolve({ slug: 'x' }) };

const everythingSentToDb = () =>
  JSON.stringify([
    mockLikeFind.mock.calls,
    mockLikeCreate.mock.calls,
    mockViewCreate.mock.calls,
  ]);

describe('blog tracking stores a pseudonymized IP', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.resetModules();
    process.env.IP_HASH_SECRET = 'test-secret';
    mockLikeFind.mockResolvedValue(null);
    mockLikeCreate.mockResolvedValue({});
    mockLikeDelete.mockResolvedValue({});
    mockViewCreate.mockResolvedValue({});
    mockPostUpdate.mockResolvedValue({ likeCount: 1, viewCount: 1 });
    mockPostFind.mockResolvedValue({ id: 'post_1', likeCount: 3 });
  });

  it('should store a hashed IP on a view, never the raw one', async () => {
    const { POST } = await import('@/app/api/blog/[slug]/view/route');
    const res = await POST(req('POST', { userAgent: 'UA' }), ctx);
    expect(res.status).toBe(200);
    const stored = mockViewCreate.mock.calls[0][0].data.ipAddress;
    expect(stored).toMatch(/^h1:[0-9a-f]{32}$/);
    expect(everythingSentToDb()).not.toContain(RAW_IP);
  });

  it('should like with a hashed IP, then unlike with the same hashed key', async () => {
    const { POST } = await import('@/app/api/blog/[slug]/like/route');

    const first = await POST(req('POST'), ctx);
    expect(((await first.json()) as { liked: boolean }).liked).toBe(true);
    const hashed = mockLikeCreate.mock.calls[0][0].data.ipAddress;
    expect(hashed).toMatch(/^h1:/);

    mockLikeFind.mockResolvedValue({ id: 'like_1' });
    const second = await POST(req('POST'), ctx);
    expect(((await second.json()) as { liked: boolean }).liked).toBe(false);
    expect(mockLikeFind.mock.calls[1][0].where.postId_ipAddress.ipAddress).toBe(
      hashed
    );
    expect(everythingSentToDb()).not.toContain(RAW_IP);
  });

  it('should look up the like status with the hashed IP (GET)', async () => {
    mockLikeFind.mockResolvedValue({ id: 'like_1' });
    const { GET } = await import('@/app/api/blog/[slug]/like/route');
    const res = await GET(req('GET'), ctx);
    expect(((await res.json()) as { isLiked: boolean }).isLiked).toBe(true);
    expect(
      mockLikeFind.mock.calls[0][0].where.postId_ipAddress.ipAddress
    ).toMatch(/^h1:/);
  });

  it('should answer 503 and store nothing when there is no secret in production', async () => {
    delete process.env.IP_HASH_SECRET;
    (process.env as Record<string, string>).NODE_ENV = 'production';
    const { POST } = await import('@/app/api/blog/[slug]/like/route');
    const res = await POST(req('POST'), ctx);
    expect(res.status).toBe(503);
    expect(mockLikeCreate).not.toHaveBeenCalled();
    (process.env as Record<string, string>).NODE_ENV = 'test';
  });

  it('should still record a view (without an IP) when there is no secret in production', async () => {
    delete process.env.IP_HASH_SECRET;
    (process.env as Record<string, string>).NODE_ENV = 'production';
    const { POST } = await import('@/app/api/blog/[slug]/view/route');
    const res = await POST(req('POST'), ctx);
    expect(res.status).toBe(200);
    expect(mockViewCreate.mock.calls[0][0].data.ipAddress).toBeNull();
    (process.env as Record<string, string>).NODE_ENV = 'test';
  });
});
