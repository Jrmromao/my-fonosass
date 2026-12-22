/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Public resource endpoints (view / download / file): anonymous callers write
// a row per call (and /file renders a PDF), so they must be rate limited.
// The real route handlers and lib/resources/rateLimit.ts run; only the
// limiter store, Prisma, the viewer lookup and the PDF renderer are mocked.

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

type Limit = { success: boolean; resetTime: number };
const mockGeneral = jest.fn<() => Promise<Limit>>();
const mockDownload = jest.fn<() => Promise<Limit>>();
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: {
    general: { checkAsync: () => mockGeneral() },
    resourceDownload: { checkAsync: () => mockDownload() },
  },
}));

const mockFindUnique = jest.fn<(args: unknown) => Promise<unknown>>();
const mockFindFirst = jest.fn<(args: unknown) => Promise<unknown>>();
const mockCreate = jest.fn<(args: unknown) => Promise<unknown>>();
const mockUpdate = jest.fn<(args: unknown) => Promise<unknown>>();
jest.mock('@/app/db', () => ({
  prisma: {
    resource: {
      findUnique: (a: unknown) => mockFindUnique(a),
      findFirst: (a: unknown) => mockFindFirst(a),
      update: (a: unknown) => mockUpdate(a),
    },
    resourceDownload: { create: (a: unknown) => mockCreate(a) },
    resourceView: { create: (a: unknown) => mockCreate(a) },
  },
}));

jest.mock('@/lib/resources/access', () => ({
  getResourceViewer: async () => ({ userId: null, canAccessPremium: false }),
}));

const mockPdf = jest.fn<() => Promise<Buffer>>();
jest.mock('@/lib/pdfGenerator', () => ({
  generateResourcePDF: () => mockPdf(),
}));

const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: (...a: unknown[]) => mockLogError(...a),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const RAW_IP = '203.0.113.9';
const OK: Limit = { success: true, resetTime: Date.now() + 1000 };
const BLOCKED: Limit = { success: false, resetTime: Date.now() + 30_000 };

const call = async (kind: 'view' | 'download' | 'file', id = 'res_1') => {
  const mod = await import(`@/app/api/resources/[id]/${kind}/route`);
  const handler = (kind === 'file' ? mod.GET : mod.POST) as (
    req: Request,
    ctx: { params: Promise<{ id: string }> }
  ) => Promise<Response>;
  return handler(
    new Request(`http://localhost/api/resources/${id}/${kind}`, {
      method: kind === 'file' ? 'GET' : 'POST',
      headers: { 'x-real-ip': RAW_IP },
    }),
    { params: Promise.resolve({ id }) }
  );
};

const freeResource = {
  id: 'res_1',
  title: 'Praxias',
  description: 'd',
  content: 'c',
  category: 'x',
  ageGroup: '3-5',
  tags: [],
  downloadCount: 0,
  rating: 0,
  createdAt: new Date('2026-01-01'),
  downloadUrl: '/f.pdf',
  isFree: true,
};

describe('public resource endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGeneral.mockResolvedValue(OK);
    mockDownload.mockResolvedValue(OK);
    mockFindUnique.mockResolvedValue(freeResource);
    mockFindFirst.mockResolvedValue(freeResource);
    mockCreate.mockResolvedValue({});
    mockUpdate.mockResolvedValue({});
    mockPdf.mockResolvedValue(Buffer.from('%PDF-1.4'));
  });

  describe('rate limiting', () => {
    it.each(['download', 'file'] as const)(
      'should answer 429 with Retry-After and write nothing for %s when the download limit is hit',
      async (kind) => {
        mockDownload.mockResolvedValue(BLOCKED);
        const res = await call(kind);
        expect(res.status).toBe(429);
        expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
        expect(((await res.json()) as { success: boolean }).success).toBe(
          false
        );
        expect(mockCreate).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockPdf).not.toHaveBeenCalled();
      }
    );

    it('should answer 429 and write nothing for view when the general limit is hit', async () => {
      mockGeneral.mockResolvedValue(BLOCKED);
      const res = await call('view');
      expect(res.status).toBe(429);
      expect(mockCreate).not.toHaveBeenCalled();
    });

    it('should not let the view limit block downloads (separate budgets)', async () => {
      mockGeneral.mockResolvedValue(BLOCKED);
      const res = await call('download');
      expect(res.status).toBe(200);
    });
  });

  describe('happy path', () => {
    it('should record a view and answer { success: true }', async () => {
      const res = await call('view');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ success: true });
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it('should record a download and return the url', async () => {
      const res = await call('download');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        success: true,
        data: { downloadUrl: '/f.pdf', title: 'Praxias' },
      });
    });

    it('should return the generated PDF for a free resource', async () => {
      const res = await call('file');
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/pdf');
    });
  });

  describe('visitor IP (LGPD)', () => {
    it.each(['view', 'download', 'file'] as const)(
      'should store a pseudonymized IP for %s, never the raw one',
      async (kind) => {
        await call(kind);
        const data = (
          mockCreate.mock.calls[0][0] as { data: { ipAddress: string } }
        ).data;
        expect(data.ipAddress).toMatch(/^h1:[0-9a-f]{32}$/);
        expect(JSON.stringify(mockCreate.mock.calls)).not.toContain(RAW_IP);
      }
    );
  });

  describe('access and errors', () => {
    it.each(['download', 'file'] as const)(
      'should answer 401 for %s of a premium resource when signed out',
      async (kind) => {
        const premium = { ...freeResource, isFree: false };
        mockFindUnique.mockResolvedValue(premium);
        mockFindFirst.mockResolvedValue(premium);
        const res = await call(kind);
        expect(res.status).toBe(401);
        expect(mockCreate).not.toHaveBeenCalled();
      }
    );

    it.each(['view', 'download', 'file'] as const)(
      'should answer 404 for %s of an unknown resource',
      async (kind) => {
        mockFindUnique.mockResolvedValue(null);
        mockFindFirst.mockResolvedValue(null);
        const res = await call(kind);
        expect(res.status).toBe(404);
      }
    );

    it('should answer 400 when the id is empty', async () => {
      const res = await call('view', '');
      expect(res.status).toBe(400);
    });

    it('should answer 500 with a generic message and log the error', async () => {
      mockFindUnique.mockRejectedValue(new Error('db password leaked'));
      const res = await call('view');
      expect(res.status).toBe(500);
      const body = (await res.json()) as { error: string };
      expect(body.error).not.toContain('password');
      expect(mockLogError).toHaveBeenCalled();
    });
  });
});
