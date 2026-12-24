/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import sharp from 'sharp';

// Profile photo routes: upload/remove/preview in the panel and the public
// photo of a visible profile. Real SecurityMiddleware, guard and validation;
// Clerk, CSRF, rate limiter, the service and S3 are mocked.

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

const mockAuth = jest.fn(async () => ({ userId: 'user_1' as string | null }));
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('@/lib/security/csrf', () => ({ validateCSRF: () => true }));
const mockRateLimit = jest.fn(async () => ({
  success: true,
  remaining: 1,
  resetTime: 0,
  totalHits: 1,
}));
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: {
    general: {
      checkAsync: () => mockRateLimit(),
      config: { maxRequests: 100 },
    },
    fileUpload: {
      checkAsync: () => mockRateLimit(),
      config: { maxRequests: 50 },
    },
  },
}));
jest.mock('@/lib/monitoring/errorTracker', () => ({
  ErrorTracker: { logError: jest.fn(), logAPIError: jest.fn() },
  AuthenticationError: class extends Error {},
}));
jest.mock('@/lib/monitoring/performanceMonitor', () => ({
  PerformanceMonitor: { startRequest: () => 'r' },
}));
jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/auth/dbUser', () => ({
  getOrCreateDbUser: async () => ({
    id: 'db-user-1',
    role: 'USER',
    email: 'x@example.com',
  }),
}));
const mockAccess = jest.fn(async () => ({
  isAdmin: false,
  subscribed: true,
  viewAs: null,
}));
jest.mock('@/lib/auth/viewAs', () => ({
  getEffectiveAccess: () => mockAccess(),
}));

const mockS3Send = jest.fn(async (_cmd: unknown) => ({
  Body: { transformToByteArray: async () => new Uint8Array([82, 73, 70, 70]) },
}));
jest.mock('@/lib/files/s3Client', () => ({
  createS3Client: () => ({ send: (c: unknown) => mockS3Send(c) }),
}));

const row = {
  id: 'pp1',
  userId: 'db-user-1',
  slug: 'ana.souza',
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
  photoKey: 'public-profiles/db-user-1/0123456789ab-cdef.webp' as string | null,
  published: true,
  publishedAt: null,
  includeFamilyPage: true,
  moderationBlocked: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

class MockPublicProfileError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
const mockService = {
  getOwnProfile: jest.fn(async (_id: string) => row as typeof row | null),
  setPhoto: jest.fn(async (_id: string, _bytes: Buffer) => row),
  removePhoto: jest.fn(
    async (_id: string) => ({ ...row, photoKey: null }) as typeof row | null
  ),
  isProfileVisible: jest.fn(async (_id: string) => true),
  getVisiblePhotoKey: jest.fn(
    async (_slug: string) => row.photoKey as string | null
  ),
};
jest.mock('@/lib/public-profile/service', () => ({
  PublicProfileError: MockPublicProfileError,
  getOwnProfile: (id: string) => mockService.getOwnProfile(id),
  setPhoto: (id: string, bytes: Buffer) => mockService.setPhoto(id, bytes),
  removePhoto: (id: string) => mockService.removePhoto(id),
  isProfileVisible: (id: string) => mockService.isProfileVisible(id),
  getVisiblePhotoKey: (slug: string) => mockService.getVisiblePhotoKey(slug),
}));

const headers = {
  'user-agent': 'jest',
  accept: '*/*',
  'accept-language': 'pt-BR',
};

const upload = async (file: File | string | null) => {
  const { POST } = await import('@/app/api/painel/perfil-publico/foto/route');
  const body = new FormData();
  if (file !== null) body.append('foto', file);
  return POST(
    new Request('http://localhost/api/painel/perfil-publico/foto', {
      method: 'POST',
      headers,
      body,
    }) as never
  );
};

const png = async () =>
  sharp({
    create: {
      width: 64,
      height: 64,
      channels: 3,
      background: { r: 1, g: 2, b: 3 },
    },
  })
    .png()
    .toBuffer();

describe('/api/painel/perfil-publico/foto', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
    mockAuth.mockResolvedValue({ userId: 'user_1' });
    mockAccess.mockResolvedValue({
      isAdmin: false,
      subscribed: true,
      viewAs: null,
    });
  });

  it('should save a valid photo and return the panel preview URL without the user id', async () => {
    const res = await upload(
      new File([await png()], 'eu.png', { type: 'image/png' })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.photoUrl).toMatch(
      /^\/api\/painel\/perfil-publico\/foto\?v=/
    );
    expect(body.data.photoUrl).not.toContain('db-user-1');
    expect(mockService.setPhoto).toHaveBeenCalledWith(
      'db-user-1',
      expect.any(Buffer)
    );
  });

  it('should use the stricter upload rate limit', async () => {
    mockRateLimit.mockResolvedValueOnce({
      success: false,
      remaining: 0,
      resetTime: Date.now() + 1000,
      totalHits: 51,
    });
    expect(
      (await upload(new File([await png()], 'eu.png', { type: 'image/png' })))
        .status
    ).toBe(429);
    expect(mockService.setPhoto).not.toHaveBeenCalled();
  });

  it('should return 400 for a missing file, a wrong type or bytes that are not an image', async () => {
    expect((await upload(null)).status).toBe(400);
    expect((await upload('texto')).status).toBe(400);
    expect(
      (await upload(new File([await png()], 'a.gif', { type: 'image/gif' })))
        .status
    ).toBe(400);
    const fake = await upload(
      new File(['<svg onload=alert(1)>'], 'a.png', { type: 'image/png' })
    );
    expect(fake.status).toBe(400);
    expect((await fake.json()).error).toMatch(/imagem válida/);
    expect(mockService.setPhoto).not.toHaveBeenCalled();
  });

  it('should return 404 when the profile was not saved yet', async () => {
    mockService.setPhoto.mockRejectedValueOnce(
      new MockPublicProfileError(404, 'Salve o perfil antes de enviar a foto.')
    );
    expect(
      (await upload(new File([await png()], 'eu.png', { type: 'image/png' })))
        .status
    ).toBe(404);
  });

  it('should return 401 when not signed in and 403 for non-subscribers', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect(
      (await upload(new File([await png()], 'eu.png', { type: 'image/png' })))
        .status
    ).toBe(401);
    mockAuth.mockResolvedValue({ userId: 'user_1' });
    mockAccess.mockResolvedValue({
      isAdmin: false,
      subscribed: false,
      viewAs: null,
    });
    expect(
      (await upload(new File([await png()], 'eu.png', { type: 'image/png' })))
        .status
    ).toBe(403);
  });

  it('should remove the photo', async () => {
    const { DELETE } =
      await import('@/app/api/painel/perfil-publico/foto/route');
    const res = await DELETE(
      new Request('http://localhost/x', { method: 'DELETE', headers }) as never
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data.photoUrl).toBeNull();
  });

  it('should serve the own photo privately for the preview, and 404 without one', async () => {
    const { GET } = await import('@/app/api/painel/perfil-publico/foto/route');
    const res = await GET(
      new Request('http://localhost/x', { headers }) as never
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    mockService.getOwnProfile.mockResolvedValueOnce({ ...row, photoKey: null });
    expect(
      (await GET(new Request('http://localhost/x', { headers }) as never))
        .status
    ).toBe(404);
  });
});

describe('GET /api/perfil-publico/foto/[slug]', () => {
  const get = async (slug: string) => {
    const { GET } = await import('@/app/api/perfil-publico/foto/[slug]/route');
    return GET(new Request('http://localhost/x') as never, {
      params: Promise.resolve({ slug }),
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
  });

  it('should serve the photo of a visible profile with a short public cache', async () => {
    const res = await get('ana.souza');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=300, s-maxage=600'
    );
  });

  it('should return 404 for a hidden profile, an invalid username or the flag off, without touching S3', async () => {
    mockService.getVisiblePhotoKey.mockResolvedValueOnce(null);
    expect((await get('ana.souza')).status).toBe(404);
    expect((await get('../segredo')).status).toBe(404);
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'false';
    expect((await get('ana.souza')).status).toBe(404);
    expect(mockS3Send).not.toHaveBeenCalled();
  });
});
