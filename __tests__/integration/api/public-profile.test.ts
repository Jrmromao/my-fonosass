/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// /api/painel/perfil-publico/* through the REAL SecurityMiddleware, route
// guard and Zod schema (with the IBGE city list). Boundaries mocked: Clerk,
// CSRF, rate limiter, the DB user lookup, the subscription check and the
// service (its database behaviour is in public-profile.docker.test.ts).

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

const mockCsrf = jest.fn(() => true);
jest.mock('@/lib/security/csrf', () => ({ validateCSRF: () => mockCsrf() }));
const mockRateOk = jest.fn(() => true);
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: {
    general: {
      checkAsync: async () => ({
        success: mockRateOk(),
        remaining: 1,
        resetTime: Date.now() + 60_000,
        totalHits: 1,
      }),
      config: { maxRequests: 100 },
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

const profileRow = {
  id: 'pp1',
  userId: 'db-user-1',
  slug: 'ana.souza' as string | null,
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
  published: false,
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
  getOwnProfile: jest.fn(
    async (_userId: string) => profileRow as typeof profileRow | null
  ),
  saveProfile: jest.fn(async (_userId: string, _input: unknown) => ({
    profile: profileRow,
    previousSlug: null as string | null,
  })),
  isUsernameAvailable: jest.fn(async (_userId: string, _name: string) => true),
  publishProfile: jest.fn(async (_userId: string) => ({
    ...profileRow,
    published: true,
  })),
  unpublishProfile: jest.fn(
    async (_userId: string) => profileRow as typeof profileRow | null
  ),
  isProfileVisible: jest.fn(async (_userId: string) => false),
};
jest.mock('@/lib/public-profile/service', () => ({
  PublicProfileError: MockPublicProfileError,
  getOwnProfile: (id: string) => mockService.getOwnProfile(id),
  saveProfile: (id: string, input: unknown) =>
    mockService.saveProfile(id, input),
  publishProfile: (id: string) => mockService.publishProfile(id),
  unpublishProfile: (id: string) => mockService.unpublishProfile(id),
  isProfileVisible: (id: string) => mockService.isProfileVisible(id),
  isUsernameAvailable: (id: string, name: string) =>
    mockService.isUsernameAvailable(id, name),
  USERNAME_TAKEN: 'Este nome de usuário já está em uso.',
}));

// Short link (docs/specs/encurtador-perfil): stats service mocked; the PDF
// builders run for real, with their input recorded.
const mockStats = jest.fn(async (_handle: string) => ({
  total: 3,
  porDia: [{ dia: '2026-12-24', cliques: 3 }],
  origens: [{ origem: 'instagram', cliques: 3 }],
}));
jest.mock('@/lib/public-profile/shortLinkService', () => ({
  getHandleClickStats: (h: string) => mockStats(h),
}));
const mockCardInput = jest.fn((_input: { profileUrl: string }) => undefined);
jest.mock('@/lib/public-profile/businessCard', () => {
  const actual = jest.requireActual(
    '@/lib/public-profile/businessCard'
  ) as typeof import('@/lib/public-profile/businessCard');
  return {
    ...actual,
    buildBusinessCardPdf: (
      input: Parameters<typeof actual.buildBusinessCardPdf>[0]
    ) => {
      mockCardInput(input);
      return actual.buildBusinessCardPdf(input);
    },
  };
});
const mockSheetInput = jest.fn(
  (_input: { profileUrl: string | null }) => undefined
);
jest.mock('@/lib/public-profile/familyPage', () => {
  const actual = jest.requireActual(
    '@/lib/public-profile/familyPage'
  ) as typeof import('@/lib/public-profile/familyPage');
  return {
    ...actual,
    buildFamilyPagePdf: (
      input: Parameters<typeof actual.buildFamilyPagePdf>[0]
    ) => {
      mockSheetInput(input);
      return actual.buildFamilyPagePdf(input);
    },
  };
});

const headers = {
  'content-type': 'application/json',
  'user-agent': 'jest',
  accept: '*/*',
  'accept-language': 'pt-BR',
};

const call = async (
  path:
    | ''
    | '/publicar'
    | '/despublicar'
    | '/folha-familia'
    | '/cartao'
    | '/cliques'
    | `/usuario?nome=${string}`,
  method: 'GET' | 'PUT' | 'POST',
  body?: unknown
) => {
  const mod = await import(
    `@/app/api/painel/perfil-publico${path.split('?')[0]}/route`
  );
  const handler = mod[method] as (req: unknown) => Promise<Response>;
  return handler(
    new Request(`http://localhost/api/painel/perfil-publico${path}`, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : typeof body === 'string'
            ? body
            : JSON.stringify(body),
    })
  );
};

const validInput = {
  username: '@Ana.Souza',
  displayName: 'Ana Souza',
  crfa: 'CRFa 3-11387',
  uf: 'SC',
  cityIbgeCode: 4205407,
  specialties: ['LINGUAGEM'],
  ageGroups: ['CRIANCAS'],
  modalities: ['PRESENCIAL'],
  whatsapp: '(48) 99192-7516',
};

describe('/api/painel/perfil-publico', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
    mockAuth.mockResolvedValue({ userId: 'user_1' });
    mockAccess.mockResolvedValue({
      isAdmin: false,
      subscribed: true,
      viewAs: null,
    });
    mockCsrf.mockReturnValue(true);
    mockService.getOwnProfile.mockResolvedValue(profileRow);
    mockService.unpublishProfile.mockResolvedValue(profileRow);
    mockService.isProfileVisible.mockResolvedValue(false);
  });

  describe('GET', () => {
    it('should return the own profile without internal ids', async () => {
      const res = await call('', 'GET');
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      const body = await res.json();
      expect(body.data).toMatchObject({
        displayName: 'Ana Souza',
        visible: false,
        username: 'ana.souza',
      });
      expect(body.data.userId).toBeUndefined();
      expect(body.data.id).toBeUndefined();
    });

    it('should return null when the profile was never saved', async () => {
      mockService.getOwnProfile.mockResolvedValue(null);
      expect(await (await call('', 'GET')).json()).toEqual({
        success: true,
        data: null,
      });
    });

    it('should return 401 when the user is not authenticated', async () => {
      mockAuth.mockResolvedValue({ userId: null });
      expect((await call('', 'GET')).status).toBe(401);
    });

    it('should return 403 when the user is not a subscriber', async () => {
      mockAccess.mockResolvedValue({
        isAdmin: false,
        subscribed: false,
        viewAs: null,
      });
      const res = await call('', 'GET');
      expect(res.status).toBe(403);
      expect((await res.json()).error).toMatch(/assinantes/);
    });

    it('should return 404 when the feature flag is off', async () => {
      process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'false';
      expect((await call('', 'GET')).status).toBe(404);
      expect(mockService.getOwnProfile).not.toHaveBeenCalled();
    });
  });

  describe('PUT', () => {
    it('should save a valid profile with normalized CRFa and WhatsApp', async () => {
      const res = await call('', 'PUT', validInput);
      expect(res.status).toBe(200);
      expect(mockService.saveProfile).toHaveBeenCalledWith(
        'db-user-1',
        expect.objectContaining({
          username: 'ana.souza',
          crfa: '3-11387',
          whatsapp: '48991927516',
          includeFamilyPage: true,
        })
      );
    });

    it('should return 400 with field errors for invalid input', async () => {
      const wrongCity = await call('', 'PUT', { ...validInput, uf: 'SP' });
      expect(wrongCity.status).toBe(400);
      expect((await wrongCity.json()).fields.cityIbgeCode).toBeDefined();

      const badPhone = await call('', 'PUT', { ...validInput, whatsapp: '1' });
      expect(badPhone.status).toBe(400);
      expect((await badPhone.json()).fields.whatsapp).toBeDefined();
      expect(mockService.saveProfile).not.toHaveBeenCalled();
    });

    it('should return 400 for extra fields and a body that is not JSON', async () => {
      expect(
        (await call('', 'PUT', { ...validInput, published: true })).status
      ).toBe(400);
      expect((await call('', 'PUT', 'not json')).status).toBe(400);
      expect(mockService.saveProfile).not.toHaveBeenCalled();
    });

    it('should return 409 with a field error when the username is taken', async () => {
      mockService.saveProfile.mockRejectedValueOnce(
        new MockPublicProfileError(409, 'Este nome de usuário já está em uso.')
      );
      const res = await call('', 'PUT', validInput);
      expect(res.status).toBe(409);
      expect((await res.json()).fields.username).toEqual([
        'Este nome de usuário já está em uso.',
      ]);
    });

    it('should return 400 for an invalid or reserved username', async () => {
      for (const username of [
        'ab',
        'ana souza',
        '.ana',
        'ana..souza',
        'admin',
        'açaí',
      ]) {
        const res = await call('', 'PUT', { ...validInput, username });
        expect([username, res.status]).toEqual([username, 400]);
      }
      expect(mockService.saveProfile).not.toHaveBeenCalled();
    });

    it('should return 401 when the user is not authenticated', async () => {
      mockAuth.mockResolvedValue({ userId: null });
      expect((await call('', 'PUT', validInput)).status).toBe(401);
    });

    it('should return 403 without a CSRF token', async () => {
      mockCsrf.mockReturnValue(false);
      expect((await call('', 'PUT', validInput)).status).toBe(403);
      expect(mockService.saveProfile).not.toHaveBeenCalled();
    });
  });

  describe('POST publicar', () => {
    it('should publish when consent is given', async () => {
      mockService.isProfileVisible.mockResolvedValue(true);
      const res = await call('/publicar', 'POST', { consent: true });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data).toMatchObject({ published: true, visible: true });
      expect(body.data.profileUrl).toBe(
        'https://www.almanaquedafala.com.br/@ana.souza'
      );
    });

    it('should return 400 without explicit consent', async () => {
      expect((await call('/publicar', 'POST', { consent: false })).status).toBe(
        400
      );
      expect((await call('/publicar', 'POST', {})).status).toBe(400);
      expect(mockService.publishProfile).not.toHaveBeenCalled();
    });

    it('should return the service refusal (403 when blocked by moderation)', async () => {
      mockService.publishProfile.mockRejectedValueOnce(
        new MockPublicProfileError(403, 'Este perfil foi suspenso pela equipe.')
      );
      const res = await call('/publicar', 'POST', { consent: true });
      expect(res.status).toBe(403);
      expect((await res.json()).error).toMatch(/suspenso/);
    });

    it('should return 401 when the user is not authenticated', async () => {
      mockAuth.mockResolvedValue({ userId: null });
      expect((await call('/publicar', 'POST', { consent: true })).status).toBe(
        401
      );
    });
  });

  describe('POST despublicar', () => {
    it('should unpublish', async () => {
      const res = await call('/despublicar', 'POST');
      expect(res.status).toBe(200);
      expect(mockService.unpublishProfile).toHaveBeenCalledWith('db-user-1');
    });

    it('should return 404 when there is no profile', async () => {
      mockService.unpublishProfile.mockResolvedValue(null);
      expect((await call('/despublicar', 'POST')).status).toBe(404);
    });

    it('should return 401 when the user is not authenticated', async () => {
      mockAuth.mockResolvedValue({ userId: null });
      expect((await call('/despublicar', 'POST')).status).toBe(401);
    });
  });

  describe('GET usuario (live availability check)', () => {
    it('should say a free username is available', async () => {
      const res = await call('/usuario?nome=@Ana.Souza', 'GET');
      expect(res.status).toBe(200);
      expect((await res.json()).data).toEqual({
        username: 'ana.souza',
        available: true,
      });
      expect(mockService.isUsernameAvailable).toHaveBeenCalledWith(
        'db-user-1',
        'ana.souza'
      );
    });

    it('should say a taken username is not available', async () => {
      mockService.isUsernameAvailable.mockResolvedValueOnce(false);
      const body = await (await call('/usuario?nome=ana.souza', 'GET')).json();
      expect(body.data).toMatchObject({
        available: false,
        message: expect.stringMatching(/em uso/),
      });
    });

    it('should explain an invalid username without querying the database', async () => {
      const body = await (await call('/usuario?nome=a', 'GET')).json();
      expect(body.data).toMatchObject({
        available: false,
        message: expect.stringMatching(/caracteres/),
      });
      expect(mockService.isUsernameAvailable).not.toHaveBeenCalled();
    });

    it('should return 400 for an overlong value and 401 when signed out', async () => {
      expect(
        (await call(`/usuario?nome=${'a'.repeat(41)}`, 'GET')).status
      ).toBe(400);
      mockAuth.mockResolvedValue({ userId: null });
      expect((await call('/usuario?nome=ana', 'GET')).status).toBe(401);
    });
  });

  describe('GET folha-familia', () => {
    it('should return a PDF', async () => {
      const res = await call('/folha-familia', 'GET');
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/pdf');
      expect(res.headers.get('content-disposition')).toContain(
        'para-a-familia.pdf'
      );
      const bytes = new Uint8Array(await res.arrayBuffer());
      expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    });

    it('should return 404 when the profile was not saved or the sheet is off', async () => {
      mockService.getOwnProfile.mockResolvedValueOnce(null);
      expect((await call('/folha-familia', 'GET')).status).toBe(404);
      mockService.getOwnProfile.mockResolvedValueOnce({
        ...profileRow,
        includeFamilyPage: false,
      });
      expect((await call('/folha-familia', 'GET')).status).toBe(404);
    });

    it('should return 403 when the user is not a subscriber', async () => {
      mockAccess.mockResolvedValue({
        isAdmin: false,
        subscribed: false,
        viewAs: null,
      });
      expect((await call('/folha-familia', 'GET')).status).toBe(403);
    });
  });

  describe('rate limit (regression: "Too many requests" on save)', () => {
    afterEach(() => mockRateOk.mockReturnValue(true));

    it('should not count panel reads, so typing the @ never blocks the save budget', async () => {
      mockRateOk.mockReturnValue(false); // budget exhausted
      expect((await call('', 'GET')).status).toBe(200);
      expect((await call('/usuario?nome=ana.souza', 'GET')).status).toBe(200);
    });

    it('should still limit writes and PDF downloads', async () => {
      mockRateOk.mockReturnValue(false);
      expect((await call('', 'PUT', validInput)).status).toBe(429);
      expect((await call('/folha-familia', 'GET')).status).toBe(429);
    });
  });

  describe('GET cartao (cartão de visita)', () => {
    it('should return a printable PDF for a live profile', async () => {
      mockService.isProfileVisible.mockResolvedValue(true);
      const res = await call('/cartao', 'GET');
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/pdf');
      expect(res.headers.get('cache-control')).toContain('no-store');
      expect(res.headers.get('content-disposition')).toContain(
        'cartao-de-visita-ana.souza.pdf'
      );
      const bytes = new Uint8Array(await res.arrayBuffer());
      expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    });

    it('should return 409 while the profile is not live (the QR code would lead nowhere)', async () => {
      mockService.isProfileVisible.mockResolvedValue(false);
      const res = await call('/cartao', 'GET');
      expect(res.status).toBe(409);
      expect((await res.json()).error).toMatch(/Publique o perfil/);
    });

    it('should return 404 when the profile was never saved', async () => {
      mockService.getOwnProfile.mockResolvedValueOnce(null);
      expect((await call('/cartao', 'GET')).status).toBe(404);
    });

    it('should return 401 when not signed in and 403 for non-subscribers', async () => {
      mockAuth.mockResolvedValue({ userId: null });
      expect((await call('/cartao', 'GET')).status).toBe(401);
      mockAuth.mockResolvedValue({ userId: 'user_1' });
      mockAccess.mockResolvedValue({
        isAdmin: false,
        subscribed: false,
        viewAs: null,
      });
      expect((await call('/cartao', 'GET')).status).toBe(403);
    });
  });

  describe('short link (docs/specs/encurtador-perfil)', () => {
    afterEach(() => {
      delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
    });

    it('should expose shortUrl only when the short domain is configured (R4, R6)', async () => {
      expect((await (await call('', 'GET')).json()).data.shortUrl).toBeNull();
      process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
      expect((await (await call('', 'GET')).json()).data.shortUrl).toBe(
        'https://almq.link/@ana.souza'
      );
    });

    it('should print the short link on the business card and use it in the family sheet QR (R4, R8)', async () => {
      mockService.isProfileVisible.mockResolvedValue(true);
      process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
      expect((await call('/cartao', 'GET')).status).toBe(200);
      expect(mockCardInput.mock.calls[0][0].profileUrl).toBe(
        'https://almq.link/@ana.souza'
      );
      expect((await call('/folha-familia', 'GET')).status).toBe(200);
      expect(mockSheetInput.mock.calls[0][0].profileUrl).toBe(
        'https://almq.link/@ana.souza'
      );
    });

    it('should keep the full link on the card and sheet without a short domain', async () => {
      mockService.isProfileVisible.mockResolvedValue(true);
      await call('/cartao', 'GET');
      await call('/folha-familia', 'GET');
      expect(mockCardInput.mock.calls[0][0].profileUrl).toMatch(
        /^https:\/\/.+\/@ana\.souza$/
      );
      expect(mockCardInput.mock.calls[0][0].profileUrl).not.toContain(
        'almq.link'
      );
      expect(mockSheetInput.mock.calls[0][0].profileUrl).toBe(
        mockCardInput.mock.calls[0][0].profileUrl
      );
    });

    it('should return the clicks of the own handle only (R5)', async () => {
      const res = await call('/cliques', 'GET');
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      expect((await res.json()).data).toMatchObject({ total: 3 });
      expect(mockStats).toHaveBeenCalledWith('ana.souza');
    });

    it('should return 404 before the profile has a handle, or with the flag off', async () => {
      mockService.getOwnProfile.mockResolvedValueOnce({
        ...profileRow,
        slug: null,
      });
      expect((await call('/cliques', 'GET')).status).toBe(404);
      process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'false';
      expect((await call('/cliques', 'GET')).status).toBe(404);
      expect(mockStats).not.toHaveBeenCalled();
    });

    it('should return 401 signed out and 403 for non-subscribers', async () => {
      mockAuth.mockResolvedValue({ userId: null });
      expect((await call('/cliques', 'GET')).status).toBe(401);
      mockAuth.mockResolvedValue({ userId: 'user_1' });
      mockAccess.mockResolvedValue({
        isAdmin: false,
        subscribed: false,
        viewAs: null,
      });
      expect((await call('/cliques', 'GET')).status).toBe(403);
      expect(mockStats).not.toHaveBeenCalled();
    });
  });
});
