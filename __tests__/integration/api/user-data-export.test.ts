/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// GET /api/user-data/export (LGPD portability): the public profile is part of
// the export (perfil público, R7) and the route needs a signed-in user.

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers as Record<string, string>),
        },
      });
    }
  }
  return { NextResponse, NextRequest: Request };
});

const mockAuth = jest.fn(async () => ({ userId: 'clerk-1' as string | null }));
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));
jest.mock('@/lib/auth/dbUser', () => ({
  getOrCreateDbUser: async () => ({ id: 'u1' }),
}));

const mockFindUser = jest.fn(async (_args: unknown) => null as unknown);
jest.mock('@/app/db', () => ({
  prisma: {
    user: { findUnique: (args: unknown) => mockFindUser(args) },
    dataExportRequest: { create: async () => ({}) },
  },
}));

const exportRequest = async () => {
  const { GET } = await import('@/app/api/user-data/export/route');
  const url = new URL('http://localhost/api/user-data/export');
  return GET(Object.assign(new Request(url), { nextUrl: url }) as never);
};

const baseUser = {
  id: 'u1',
  email: 'pessoa@example.com',
  fullName: 'Pessoa',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  subscriptions: null,
  consentRecords: [],
  downloadHistory: [],
};

describe('GET /api/user-data/export', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({ userId: 'clerk-1' });
  });

  it('should include the public profile when the user has one', async () => {
    mockFindUser.mockResolvedValue({
      ...baseUser,
      publicProfile: {
        displayName: 'Ana Souza',
        crfa: '3-11387',
        uf: 'SC',
        cityIbgeCode: 4205407,
        neighborhood: null,
        specialties: ['LINGUAGEM'],
        ageGroups: ['CRIANCAS'],
        modalities: ['PRESENCIAL'],
        bio: null,
        whatsapp: '48991927516',
        slug: 'ana-souza',
        published: true,
        publishedAt: new Date('2026-12-01T00:00:00Z'),
        includeFamilyPage: true,
        createdAt: new Date('2026-11-01T00:00:00Z'),
        updatedAt: new Date('2026-12-01T00:00:00Z'),
      },
    });

    const res = await exportRequest();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const data = JSON.parse(await res.text());
    expect(data.publicProfile).toMatchObject({
      displayName: 'Ana Souza',
      whatsapp: '48991927516',
      published: true,
    });
    expect(mockFindUser).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({ publicProfile: true }),
      })
    );
  });

  it('should export publicProfile as null when there is none', async () => {
    mockFindUser.mockResolvedValue({ ...baseUser, publicProfile: null });
    const data = JSON.parse(await (await exportRequest()).text());
    expect(data.publicProfile).toBeNull();
  });

  it('should return 401 when the user is not authenticated', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const res = await exportRequest();
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ success: false });
  });
});
