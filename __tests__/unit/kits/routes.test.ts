/**
 * @jest-environment node
 */
// docs/specs/kits-compartilhaveis, R1, R5, R8.
const mockAuth = jest.fn();
const mockUser = jest.fn();
const mockCreate = jest.fn();
const mockCount = jest.fn();
const mockDelete = jest.fn();
const mockRequireAdmin = jest.fn();

jest.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: ResponseInit) =>
      new Response(JSON.stringify(body), init),
  },
}));
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('@/app/db', () => ({
  prisma: { user: { findUnique: () => mockUser() } },
}));
jest.mock('@/lib/security/securityMiddleware', () => ({
  SecurityMiddleware: { apply: async () => ({ success: true }) },
}));
jest.mock('@/lib/activities/approval', () => {
  class Denied extends Error {
    status: number;
    constructor(code: number) {
      super('negado');
      this.status = code;
    }
  }
  return {
    Denied,
    requireAdmin: () => mockRequireAdmin(),
    errorResponse: (e: Denied) => ({
      body: { error: e.message },
      status: e.status,
    }),
  };
});
jest.mock('@/lib/kits/service', () => ({
  KitError: class extends Error {},
  createKit: (...a: unknown[]) => mockCreate(...a),
  listKits: async () => [],
  deleteKit: (...a: unknown[]) => mockDelete(...a),
  searchKitActivities: async () => [],
  listLibraryKits: async () => [],
  getKitPreview: async () => ({ slug: 'x' }),
  countKit: (...a: unknown[]) => mockCount(...a),
}));

import { GET, POST } from '@/app/api/admin/kits/route';
import { GET as searchActivities } from '@/app/api/admin/kits/atividades/route';
import { GET as libraryKits } from '@/app/api/kits/route';
import { DELETE as removeKit } from '@/app/api/admin/kits/[id]/route';
import { POST as countSignup } from '@/app/api/kits/[slug]/conta/route';

const { Denied } = jest.requireMock('@/lib/activities/approval');
const original = process.env.NEXT_PUBLIC_KITS_ENABLED;

const body = {
  title: 'Kit de teste',
  tip: 'Uso nas primeiras sessões.',
  activityIds: ['a', 'b'],
};
const request = (json?: unknown, cookie?: string) =>
  ({
    json: async () => json,
    cookies: { get: () => cookie },
  }) as never;
const params = { params: Promise.resolve({ slug: 'kit-de-teste' }) };

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NEXT_PUBLIC_KITS_ENABLED = 'true';
  mockRequireAdmin.mockResolvedValue({ dbUserId: 'admin1' });
  mockCreate.mockResolvedValue({ id: 'k1', slug: 'kit-de-teste' });
  mockAuth.mockResolvedValue({ userId: 'user_1' });
  mockUser.mockResolvedValue({ createdAt: new Date() });
});
afterAll(() => {
  process.env.NEXT_PUBLIC_KITS_ENABLED = original;
});

describe('admin kits', () => {
  it('should create a kit for an admin', async () => {
    const res = await POST(request(body));
    expect(res.status).toBe(201);
    expect(mockCreate).toHaveBeenCalledWith(
      'admin1',
      expect.objectContaining({ published: false })
    );
  });

  it.each([401, 403])('should answer %i without the role', async (status) => {
    mockRequireAdmin.mockRejectedValue(new Denied(status));
    expect((await POST(request(body))).status).toBe(status);
    expect((await GET(request())).status).toBe(status);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('should accept an unfinished draft', async () => {
    const res = await POST(request({ title: '', tip: '', activityIds: [] }));
    expect(res.status).toBe(201);
  });

  it.each([
    { ...body, published: true, activityIds: ['a'] },
    { ...body, published: true, title: '' },
    { ...body, published: true, tip: 'curto' },
    { ...body, activityIds: ['a', 'a'] },
    { ...body, authorId: 'someone' },
  ])('should answer 400 for %j', async (bad) => {
    expect((await POST(request(bad))).status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('should not exist with the feature off', async () => {
    process.env.NEXT_PUBLIC_KITS_ENABLED = '';
    expect((await POST(request(body))).status).toBe(404);
  });
});

describe('new account from a kit', () => {
  it('should count it once and mark the browser', async () => {
    const res = await countSignup(request(), params);
    expect(mockCount).toHaveBeenCalledWith('kit-de-teste', 'signups');
    expect(res.headers.get('set-cookie')).toContain('HttpOnly');
  });

  it('should ignore an old account', async () => {
    mockUser.mockResolvedValue({ createdAt: new Date('2025-01-01') });
    await countSignup(request(), params);
    expect(mockCount).not.toHaveBeenCalled();
  });

  it('should ignore a browser already counted', async () => {
    await countSignup(request(undefined, '1'), params);
    expect(mockCount).not.toHaveBeenCalled();
  });

  it('should require a signed-in user', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect((await countSignup(request(), params)).status).toBe(401);
  });
});

describe('picker and library shelf', () => {
  const search = () =>
    searchActivities({
      nextUrl: new URL('https://x.test/?busca=sapo'),
    } as never);

  it('should search only for admins', async () => {
    expect((await search()).status).toBe(200);
    mockRequireAdmin.mockRejectedValue(new Denied(403));
    expect((await search()).status).toBe(403);
  });

  it('should show the shelf only to signed-in people', async () => {
    expect((await libraryKits()).status).toBe(200);
    mockAuth.mockResolvedValue({ userId: null });
    expect((await libraryKits()).status).toBe(401);
  });
});

describe('delete a kit', () => {
  const remove = (id: string) =>
    removeKit(request(), { params: Promise.resolve({ id }) });
  const id = 'cmy0000000000000000000000';

  it('should delete for an admin', async () => {
    expect((await remove(id)).status).toBe(200);
    expect(mockDelete).toHaveBeenCalledWith(id);
  });

  it.each([401, 403])('should answer %i without the role', async (status) => {
    mockRequireAdmin.mockRejectedValue(new Denied(status));
    expect((await remove(id)).status).toBe(status);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('should not accept a made-up id', async () => {
    expect((await remove('../x')).status).toBe(404);
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
