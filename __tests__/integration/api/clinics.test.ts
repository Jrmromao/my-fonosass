/**
 * @jest-environment node
 *
 * Clinic API routes (docs/specs/clinicas): real route handlers, guard
 * (SecurityMiddleware, flag, subscriber check) and Zod schemas; the clinic
 * domain modules, Clerk, CSRF and the rate limiter are mocked. Behaviour of
 * the domain itself is covered against a real database in
 * clinics.docker.test.ts.
 */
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
const mockGetUser = jest.fn(async (_id: string) => ({
  primaryEmailAddressId: 'e1',
  emailAddresses: [
    {
      id: 'e1',
      emailAddress: 'Ana@Example.com',
      verification: { status: 'verified' as string },
    },
  ],
}));
jest.mock('@clerk/nextjs/server', () => ({
  auth: () => mockAuth(),
  clerkClient: async () => ({
    users: { getUser: (id: string) => mockGetUser(id) },
  }),
}));
const mockCsrf = jest.fn(() => true);
jest.mock('@/lib/security/csrf', () => ({ validateCSRF: () => mockCsrf() }));
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: {
    general: {
      checkAsync: async () => ({
        success: true,
        remaining: 1,
        resetTime: 0,
        totalHits: 1,
      }),
      config: { maxRequests: 100 },
    },
    fileUpload: {
      checkAsync: async () => ({
        success: true,
        remaining: 1,
        resetTime: 0,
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
    email: 'ana@example.com',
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
const mockAudit = jest.fn(async (_i: { action: string }) => true);
jest.mock('@/lib/audit/audit', () => ({
  ...jest.requireActual('@/lib/audit/audit'),
  recordAudit: (i: { action: string }) => mockAudit(i),
}));
const mockRequireAdmin = jest.fn(async () => ({
  userId: 'admin_1',
  dbUserId: 'db-admin',
}));
jest.mock('@/lib/activities/approval', () => {
  class AuthzError extends Error {
    status: 401 | 403;
    constructor(code: 401 | 403) {
      super('authz');
      this.status = code;
    }
  }
  return { AuthzError, requireAdmin: () => mockRequireAdmin() };
});
jest.mock('@/app/db', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(async () => ({
        email: 'dona@example.com',
        fullName: 'Dona',
      })),
    },
  },
}));
const mockEmail = {
  sendClinicReviewResult: jest.fn(async (_i: unknown) => undefined),
};
jest.mock('@/services/emailService', () => ({ EmailService: mockEmail }));

import { ClinicError } from '@/lib/clinics/errors';

const clinicRow = {
  id: 'c1',
  ownerId: 'db-user-1',
  handle: 'clinica.fala',
  name: 'Clínica Fala',
  cnpj: '11222333000181',
  showCnpj: false,
  cep: '89700000',
  street: 'Rua',
  number: '1',
  complement: null,
  neighborhood: 'Centro',
  uf: 'SC',
  cityIbgeCode: 4204301,
  whatsapp: '49999991234',
  phone: null,
  hours: null,
  instagram: null,
  website: null,
  bio: null,
  logoKey: null,
  status: 'DRAFT',
  rejectionReason: null,
  needsReview: false,
  suspended: false,
  suspendedAt: null,
  published: false,
  submittedAt: null,
  approvedAt: null,
  seatLimit: 5,
  theme: 'PADRAO',
  services: [] as string[],
  coverKey: null as string | null,
  story: null,
  foundedYear: null,
  techLeadName: null,
  techLeadCrfa: null,
  amenities: [] as string[],
  photoKeys: [] as string[],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockService = {
  getOwnClinic: jest.fn(
    async (_o: string) => clinicRow as typeof clinicRow | null
  ),
  isClinicVisible: jest.fn(async (_id: string) => false),
  saveClinic: jest.fn(async (_o: string, _i: unknown) => ({
    clinic: clinicRow,
    previousHandle: null,
  })),
  submitClinic: jest.fn(async (_o: string) => ({
    ...clinicRow,
    status: 'PENDING_REVIEW',
  })),
  unpublishClinic: jest.fn(async (_o: string) => clinicRow),
  isClinicHandleAvailable: jest.fn(async (_o: string, _h: string) => true),
  moderateClinic: jest.fn(async (_id: string, _i: unknown) => ({
    clinic: { ...clinicRow, status: 'APPROVED' },
    stoppedPaying: false,
    resumedPaying: false,
  })),
  setSeatLimit: jest.fn(async (_id: string, n: number) => ({
    ...clinicRow,
    seatLimit: n,
  })),
  listClinicsForAdmin: jest.fn(async () => ({
    clinics: [],
    page: 1,
    total: 0,
    totalPages: 1,
  })),
  setCover: jest.fn(async (_o: string, _b: Buffer) => ({
    ...clinicRow,
    coverKey: 'clinics/c1/cover-11111111-2222-3333-4444-555555555555.webp',
  })),
  removeCover: jest.fn(
    async (_o: string) => clinicRow as typeof clinicRow | null
  ),
  getVisibleCoverKey: jest.fn(async (_h: string) => null as string | null),
  previewAccess: jest.fn(
    async (_u: string, _c: string) =>
      null as { clinicId: string; isOwner: boolean } | null
  ),
  getPreviewImageKey: jest.fn(
    async (_c: string, _k: string) => 'clinics/c1/x.webp' as string | null
  ),
  addSpacePhoto: jest.fn(async (_o: string, _b: Buffer) => ({
    ...clinicRow,
    photoKeys: ['clinics/c1/photo-11111111-2222-3333-4444-555555555555.webp'],
  })),
  removeSpacePhoto: jest.fn(async (_o: string, _id: string) => clinicRow),
  getVisibleSpacePhotoKey: jest.fn(
    async (_h: string, _id: string) => null as string | null
  ),
  getOwnSpacePhotoKey: jest.fn(
    async (_o: string, _id: string) => null as string | null
  ),
  reorderSpacePhotos: jest.fn(async (_o: string, _ids: string[]) => clinicRow),
};
// Roles are tested against a real database (clinic-permissions.docker.test.ts).
jest.mock('@/lib/clinics/permissions', () => ({
  isClinicAdministrator: async () => false,
  findManagedClinic: async (id: string) => {
    const clinic = await mockService.getOwnClinic(id);
    return clinic ? { clinic, role: 'responsible' } : null;
  },
}));
jest.mock('@/lib/clinics/service', () => ({
  getOwnClinic: (o: string) => mockService.getOwnClinic(o),
  isClinicVisible: (id: string) => mockService.isClinicVisible(id),
  saveClinic: (o: string, i: unknown) => mockService.saveClinic(o, i),
  submitClinic: (o: string) => mockService.submitClinic(o),
  unpublishClinic: (o: string) => mockService.unpublishClinic(o),
  isClinicHandleAvailable: (o: string, h: string) =>
    mockService.isClinicHandleAvailable(o, h),
  moderateClinic: (id: string, i: unknown) => mockService.moderateClinic(id, i),
  setSeatLimit: (id: string, n: number) => mockService.setSeatLimit(id, n),
  listClinicsForAdmin: () => mockService.listClinicsForAdmin(),
  setCover: (o: string, b: Buffer) => mockService.setCover(o, b),
  removeCover: (o: string) => mockService.removeCover(o),
  getVisibleCoverKey: (h: string) => mockService.getVisibleCoverKey(h),
  previewAccess: (u: string, c: string) => mockService.previewAccess(u, c),
  getPreviewImageKey: (c: string, k: string) =>
    mockService.getPreviewImageKey(c, k),
  addSpacePhoto: (o: string, b: Buffer) => mockService.addSpacePhoto(o, b),
  removeSpacePhoto: (o: string, id: string) =>
    mockService.removeSpacePhoto(o, id),
  getVisibleSpacePhotoKey: (h: string, id: string) =>
    mockService.getVisibleSpacePhotoKey(h, id),
  getOwnSpacePhotoKey: (o: string, id: string) =>
    mockService.getOwnSpacePhotoKey(o, id),
  reorderSpacePhotos: (o: string, ids: string[]) =>
    mockService.reorderSpacePhotos(o, ids),
}));
const mockStats = jest.fn(async (_handle: string) => ({
  total: 0,
  porDia: [] as { dia: string; cliques: number }[],
  origens: [] as { origem: string; cliques: number }[],
}));
jest.mock('@/lib/public-profile/shortLinkService', () => ({
  getHandleClickStats: (h: string) => mockStats(h),
}));
const mockS3Send = jest.fn(async (_c: unknown) => ({
  Body: { transformToByteArray: async () => new Uint8Array([82, 73, 70, 70]) },
}));
jest.mock('@/lib/files/s3Client', () => ({
  createS3Client: () => ({ send: (c: unknown) => mockS3Send(c) }),
}));

const mockTeam = {
  getTeam: jest.fn(async (_id: string) => ({
    seatLimit: 5,
    seatsUsed: 0,
    members: [],
  })),
  createInvite: jest.fn(async (_o: string, _e: string, _b: string) => ({
    id: 'm1',
  })),
  resendInvite: jest.fn(async (_o: string, _m: string) => undefined),
  changeBilling: jest.fn(
    async (_o: string, _m: string, _b: string) => undefined
  ),
  removeMember: jest.fn(async (_o: string, _m: string) => undefined),
  getMyClinics: jest.fn(async (_u: string, _e: string) => ({
    invites: [],
    clinics: [],
  })),
  acceptInvite: jest.fn(
    async (_p: { verifiedEmail: string; confirmOwnCancel: boolean }) => ({
      ownCancelScheduled: false,
      ownSubscriptionEndsAt: null as Date | null,
    })
  ),
  declineInvite: jest.fn(async (_p: unknown) => undefined),
  leaveClinic: jest.fn(async (_u: string, _c: string) => undefined),
  keepOwnSubscription: jest.fn(async (_u: string, _c: string) => undefined),
  chooseFreeAccount: jest.fn(async (_u: string, _c: string) => undefined),
};
jest.mock('@/lib/clinics/team', () => ({
  getTeam: (id: string) => mockTeam.getTeam(id),
  createInvite: (o: string, e: string, b: string) =>
    mockTeam.createInvite(o, e, b),
  resendInvite: (o: string, m: string) => mockTeam.resendInvite(o, m),
  changeBilling: (o: string, m: string, b: string) =>
    mockTeam.changeBilling(o, m, b),
  removeMember: (o: string, m: string) => mockTeam.removeMember(o, m),
  getMyClinics: (u: string, e: string) => mockTeam.getMyClinics(u, e),
  acceptInvite: (p: { verifiedEmail: string; confirmOwnCancel: boolean }) =>
    mockTeam.acceptInvite(p),
  declineInvite: (p: unknown) => mockTeam.declineInvite(p),
  leaveClinic: (u: string, c: string) => mockTeam.leaveClinic(u, c),
  keepOwnSubscription: (u: string, c: string) =>
    mockTeam.keepOwnSubscription(u, c),
  chooseFreeAccount: (u: string, c: string) => mockTeam.chooseFreeAccount(u, c),
}));
const mockLife = {
  onClinicSuspended: jest.fn(async (_id: string) => 1),
  onClinicUnsuspended: jest.fn(async (_id: string) => 1),
  runClinicAccessJob: jest.fn(async () => ({
    reminders: 1,
    endNotices: 0,
    expiredInvites: 2,
  })),
};
jest.mock('@/lib/clinics/lifecycle', () => ({
  onClinicSuspended: (id: string) => mockLife.onClinicSuspended(id),
  onClinicUnsuspended: (id: string) => mockLife.onClinicUnsuspended(id),
  runClinicAccessJob: () => mockLife.runClinicAccessJob(),
}));

const headers = {
  'content-type': 'application/json',
  'user-agent': 'jest',
  accept: '*/*',
  'accept-language': 'pt-BR',
};

type Method = 'GET' | 'PUT' | 'POST' | 'PATCH' | 'DELETE';

async function call(
  route: string,
  method: Method,
  opts: {
    body?: unknown;
    params?: Record<string, string>;
    url?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<Response> {
  const mod = await import(`@/app/api/${route}/route`);
  const handler = mod[method] as (
    req: unknown,
    ctx?: unknown
  ) => Promise<Response>;
  const url = opts.url ?? `http://localhost/api/${route}`;
  return handler(
    new Request(url, {
      method,
      headers: { ...headers, ...opts.headers },
      body:
        opts.body === undefined
          ? undefined
          : typeof opts.body === 'string'
            ? opts.body
            : JSON.stringify(opts.body),
    }),
    opts.params ? { params: Promise.resolve(opts.params) } : undefined
  );
}

const validClinic = {
  name: 'Clínica Fala',
  handle: '@Clinica.Fala',
  cnpj: '11.222.333/0001-81',
  cep: '89700-000',
  street: 'Rua',
  number: '1',
  neighborhood: 'Centro',
  uf: 'SC',
  cityIbgeCode: 4204301,
  whatsapp: '(49) 99999-1234',
};

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
  process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
  // Most tests exercise open registration; the closed default has its own.
  process.env.NEXT_PUBLIC_CLINICS_OPEN = 'true';
  mockAuth.mockResolvedValue({ userId: 'user_1' });
  mockAccess.mockResolvedValue({
    isAdmin: false,
    subscribed: true,
    viewAs: null,
  });
  mockCsrf.mockReturnValue(true);
  mockService.getOwnClinic.mockResolvedValue(clinicRow);
});

describe('owner routes /api/painel/clinica', () => {
  it('should return 404 for every route when the clinics flag is off', async () => {
    process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'false';
    expect((await call('painel/clinica', 'GET')).status).toBe(404);
    expect((await call('painel/convites-clinica', 'GET')).status).toBe(404);
    expect((await call('admin/clinicas', 'GET')).status).toBe(404);
    expect(mockService.getOwnClinic).not.toHaveBeenCalled();
  });

  it('should return 404 when the public profile flag is off (clinics depend on it)', async () => {
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'false';
    expect((await call('painel/clinica', 'GET')).status).toBe(404);
  });

  it('should return the clinic and the team, without the owner id', async () => {
    const res = await call('painel/clinica', 'GET');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const { data } = await res.json();
    expect(data.clinic).toMatchObject({
      handle: 'clinica.fala',
      visible: false,
    });
    expect(data.clinic.ownerId).toBeUndefined();
    expect(data.team).toEqual({ seatLimit: 5, seatsUsed: 0, members: [] });
  });

  it('should return 401 when not signed in and 403 for non-subscribers', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect((await call('painel/clinica', 'GET')).status).toBe(401);
    mockAuth.mockResolvedValue({ userId: 'user_1' });
    mockAccess.mockResolvedValue({
      isAdmin: false,
      subscribed: false,
      viewAs: null,
    });
    const res = await call('painel/clinica', 'PUT', { body: validClinic });
    expect(res.status).toBe(403);
    expect(mockService.saveClinic).not.toHaveBeenCalled();
  });

  it('should save a valid clinic with normalized fields', async () => {
    const res = await call('painel/clinica', 'PUT', { body: validClinic });
    expect(res.status).toBe(200);
    expect(mockService.saveClinic).toHaveBeenCalledWith(
      'db-user-1',
      expect.objectContaining({
        handle: 'clinica.fala',
        cnpj: '11222333000181',
        cep: '89700000',
      })
    );
  });

  it('should return 400 with field errors for invalid input and unknown fields', async () => {
    const res = await call('painel/clinica', 'PUT', {
      body: { ...validClinic, cnpj: '123' },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).fields.cnpj).toBeDefined();
    expect(
      (
        await call('painel/clinica', 'PUT', {
          body: { ...validClinic, ownerId: 'x' },
        })
      ).status
    ).toBe(400);
    expect(
      (await call('painel/clinica', 'PUT', { body: 'not json' })).status
    ).toBe(400);
  });

  it('should return 409 with a handle field error when the @ is taken', async () => {
    mockService.saveClinic.mockRejectedValueOnce(
      new ClinicError(409, 'Este nome de usuário já está em uso.')
    );
    const res = await call('painel/clinica', 'PUT', { body: validClinic });
    expect(res.status).toBe(409);
    expect((await res.json()).fields.handle).toEqual([
      'Este nome de usuário já está em uso.',
    ]);
  });

  it('should refuse writes without a valid CSRF token', async () => {
    mockCsrf.mockReturnValue(false);
    const res = await call('painel/clinica', 'PUT', { body: validClinic });
    expect(res.status).toBe(403);
    expect(mockService.saveClinic).not.toHaveBeenCalled();
  });

  it('should hide unexpected errors behind a pt-BR message', async () => {
    mockService.saveClinic.mockRejectedValueOnce(new Error('SQL detail'));
    const res = await call('painel/clinica', 'PUT', { body: validClinic });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('SQL');
  });

  it('should check a handle: invalid, taken and free', async () => {
    const check = (nome: string) =>
      call('painel/clinica/usuario', 'GET', {
        url: `http://localhost/api/painel/clinica/usuario?nome=${nome}`,
      });
    expect((await (await check('a')).json()).data.available).toBe(false);
    mockService.isClinicHandleAvailable.mockResolvedValueOnce(false);
    expect((await (await check('clinica.fala')).json()).data).toMatchObject({
      available: false,
    });
    expect((await (await check('clinica.fala')).json()).data).toMatchObject({
      available: true,
    });
    expect((await check('x'.repeat(41))).status).toBe(400);
  });

  it('should submit only with explicit consent', async () => {
    expect(
      (await call('painel/clinica/enviar', 'POST', { body: {} })).status
    ).toBe(400);
    const res = await call('painel/clinica/enviar', 'POST', {
      body: { consent: true },
    });
    expect(res.status).toBe(200);
    expect((await res.json()).data.clinic.status).toBe('PENDING_REVIEW');
  });

  it('should pass a suspended clinic refusal through (403)', async () => {
    mockService.submitClinic.mockRejectedValueOnce(
      new ClinicError(403, 'Esta clínica foi suspensa.')
    );
    expect(
      (await call('painel/clinica/enviar', 'POST', { body: { consent: true } }))
        .status
    ).toBe(403);
  });

  it('should take the clinic offline', async () => {
    expect((await call('painel/clinica/despublicar', 'POST')).status).toBe(200);
    expect(mockService.unpublishClinic).toHaveBeenCalledWith('db-user-1');
  });

  it('should invite by e-mail with "A clínica paga" by default and map seat and rate errors', async () => {
    const res = await call('painel/clinica/convites', 'POST', {
      body: { email: ' Bia@Example.com ' },
    });
    expect(res.status).toBe(201);
    expect(mockTeam.createInvite).toHaveBeenCalledWith(
      'db-user-1',
      'bia@example.com',
      'CLINIC'
    );

    expect(
      (await call('painel/clinica/convites', 'POST', { body: { email: 'x' } }))
        .status
    ).toBe(400);
    mockTeam.createInvite.mockRejectedValueOnce(
      new ClinicError(422, 'Vagas esgotadas.')
    );
    expect(
      (
        await call('painel/clinica/convites', 'POST', {
          body: { email: 'a@b.com' },
        })
      ).status
    ).toBe(422);
    mockTeam.createInvite.mockRejectedValueOnce(
      new ClinicError(429, 'Muitos convites.')
    );
    expect(
      (
        await call('painel/clinica/convites', 'POST', {
          body: { email: 'a@b.com' },
        })
      ).status
    ).toBe(429);
  });

  it('should resend an invitation', async () => {
    const res = await call('painel/clinica/convites/[id]/reenviar', 'POST', {
      params: { id: 'm1' },
    });
    expect(res.status).toBe(200);
    expect(mockTeam.resendInvite).toHaveBeenCalledWith('db-user-1', 'm1');
    expect(
      (
        await call('painel/clinica/convites/[id]/reenviar', 'POST', {
          params: { id: '' },
        })
      ).status
    ).toBe(400);
  });

  it('should change who pays and remove a member, with audit events', async () => {
    const patch = await call('painel/clinica/equipe/[memberId]', 'PATCH', {
      params: { memberId: 'm1' },
      body: { billing: 'SELF' },
    });
    expect(patch.status).toBe(200);
    expect(mockTeam.changeBilling).toHaveBeenCalledWith(
      'db-user-1',
      'm1',
      'SELF'
    );
    expect(
      (
        await call('painel/clinica/equipe/[memberId]', 'PATCH', {
          params: { memberId: 'm1' },
          body: {},
        })
      ).status
    ).toBe(400);

    const del = await call('painel/clinica/equipe/[memberId]', 'DELETE', {
      params: { memberId: 'm1' },
    });
    expect(del.status).toBe(200);
    expect(mockAudit.mock.calls.map((c) => c[0].action)).toEqual([
      'clinic.member.billing_change',
      'clinic.member.end',
    ]);
  });
});

describe('professional routes', () => {
  it('should list invitations by the live verified e-mail, without needing a subscription', async () => {
    mockAccess.mockResolvedValue({
      isAdmin: false,
      subscribed: false,
      viewAs: null,
    });
    const res = await call('painel/convites-clinica', 'GET');
    expect(res.status).toBe(200);
    expect(mockTeam.getMyClinics).toHaveBeenCalledWith(
      'db-user-1',
      'ana@example.com'
    );
  });

  it('should not use an unverified e-mail to find invitations', async () => {
    mockGetUser.mockResolvedValueOnce({
      primaryEmailAddressId: 'e1',
      emailAddresses: [
        {
          id: 'e1',
          emailAddress: 'ana@example.com',
          verification: { status: 'unverified' },
        },
      ],
    });
    await call('painel/convites-clinica', 'GET');
    expect(mockTeam.getMyClinics).toHaveBeenCalledWith('db-user-1', '');
  });

  it('should return 401 when not signed in', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect((await call('painel/convites-clinica', 'GET')).status).toBe(401);
    expect(
      (
        await call('painel/convites-clinica/[id]/aceitar', 'POST', {
          params: { id: 'm1' },
          body: {},
        })
      ).status
    ).toBe(401);
  });

  it('should accept with the verified e-mail and pass the own-cancel confirmation, with audit', async () => {
    const res = await call('painel/convites-clinica/[id]/aceitar', 'POST', {
      params: { id: 'm1' },
      body: { confirmOwnCancel: true },
    });
    expect(res.status).toBe(200);
    expect(mockTeam.acceptInvite).toHaveBeenCalledWith({
      userId: 'db-user-1',
      verifiedEmail: 'ana@example.com',
      memberId: 'm1',
      confirmOwnCancel: true,
      keepOwn: false,
    });
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'clinic.member.accept' })
    );
  });

  it('should refuse acceptance without a verified e-mail (403) and with invalid body (400)', async () => {
    mockGetUser.mockResolvedValueOnce({
      primaryEmailAddressId: 'e1',
      emailAddresses: [
        {
          id: 'e1',
          emailAddress: 'ana@example.com',
          verification: { status: 'unverified' },
        },
      ],
    });
    expect(
      (
        await call('painel/convites-clinica/[id]/aceitar', 'POST', {
          params: { id: 'm1' },
          body: {},
        })
      ).status
    ).toBe(403);
    expect(
      (
        await call('painel/convites-clinica/[id]/aceitar', 'POST', {
          params: { id: 'm1' },
          body: { confirmOwnCancel: false },
        })
      ).status
    ).toBe(400);
    expect(mockTeam.acceptInvite).not.toHaveBeenCalled();
  });

  it('should pass "Entrar e manter a minha assinatura" through, and refuse both options at once', async () => {
    const ok = await call('painel/convites-clinica/[id]/aceitar', 'POST', {
      params: { id: 'm1' },
      body: { keepOwn: true },
    });
    expect(ok.status).toBe(200);
    expect(mockTeam.acceptInvite).toHaveBeenCalledWith(
      expect.objectContaining({ keepOwn: true, confirmOwnCancel: false })
    );
    const both = await call('painel/convites-clinica/[id]/aceitar', 'POST', {
      params: { id: 'm1' },
      body: { keepOwn: true, confirmOwnCancel: true },
    });
    expect(both.status).toBe(400);
  });

  it('should map acceptance refusals: own-cancel confirmation (400), expired (410), Stripe (502)', async () => {
    for (const status of [400, 410, 502] as const) {
      mockTeam.acceptInvite.mockRejectedValueOnce(new ClinicError(status, 'x'));
      const res = await call('painel/convites-clinica/[id]/aceitar', 'POST', {
        params: { id: 'm1' },
        body: {},
      });
      expect(res.status).toBe(status);
    }
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('should decline, leave, keep the own subscription and choose the free account', async () => {
    expect(
      (
        await call('painel/convites-clinica/[id]/recusar', 'POST', {
          params: { id: 'm1' },
        })
      ).status
    ).toBe(200);
    expect(
      (
        await call('painel/clinicas/[id]/sair', 'POST', {
          params: { id: 'c1' },
        })
      ).status
    ).toBe(200);
    expect(mockTeam.leaveClinic).toHaveBeenCalledWith('db-user-1', 'c1');
    expect(
      (
        await call('painel/clinicas/[id]/manter-assinatura', 'POST', {
          params: { id: 'c1' },
        })
      ).status
    ).toBe(200);
    expect(
      (
        await call('painel/clinicas/[id]/continuar', 'POST', {
          params: { id: 'c1' },
          body: { choice: 'FREE_ACCOUNT' },
        })
      ).status
    ).toBe(200);
    expect(mockTeam.chooseFreeAccount).toHaveBeenCalledWith('db-user-1', 'c1');
    expect(mockAudit.mock.calls.map((c) => c[0].action)).toEqual([
      'clinic.member.end',
      'clinic.member.keep_own_subscription',
      'clinic.member.continuation',
    ]);
  });

  it('should return 400 for an invalid continuation choice and 409 when nothing is pending', async () => {
    expect(
      (
        await call('painel/clinicas/[id]/continuar', 'POST', {
          params: { id: 'c1' },
          body: { choice: 'DELETE' },
        })
      ).status
    ).toBe(400);
    mockTeam.keepOwnSubscription.mockRejectedValueOnce(
      new ClinicError(409, 'Nada a desfazer.')
    );
    expect(
      (
        await call('painel/clinicas/[id]/manter-assinatura', 'POST', {
          params: { id: 'c1' },
        })
      ).status
    ).toBe(409);
  });
});

describe('admin routes /api/admin/clinicas', () => {
  it('should list the queue for admins and refuse others (401, 403)', async () => {
    expect((await call('admin/clinicas', 'GET')).status).toBe(200);
    const { AuthzError } = jest.requireMock('@/lib/activities/approval') as {
      AuthzError: new (s: 401 | 403) => Error;
    };
    mockRequireAdmin.mockRejectedValueOnce(new AuthzError(403));
    expect((await call('admin/clinicas', 'GET')).status).toBe(403);
    mockRequireAdmin.mockRejectedValueOnce(new AuthzError(401));
    expect((await call('admin/clinicas', 'GET')).status).toBe(401);
  });

  it('should approve, audit and e-mail the owner', async () => {
    const res = await call('admin/clinicas/[id]/moderar', 'POST', {
      params: { id: 'c1' },
      body: { action: 'approve' },
    });
    expect(res.status).toBe(200);
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.clinic.approve',
        actorId: 'db-admin',
      })
    );
    expect(mockEmail.sendClinicReviewResult).toHaveBeenCalledWith(
      expect.objectContaining({ approved: true })
    );
  });

  it('should start the team grace when suspending', async () => {
    mockService.moderateClinic.mockResolvedValueOnce({
      clinic: { ...clinicRow, status: 'APPROVED', suspended: true },
      stoppedPaying: true,
      resumedPaying: false,
    });
    await call('admin/clinicas/[id]/moderar', 'POST', {
      params: { id: 'c1' },
      body: { action: 'suspend' },
    });
    expect(mockLife.onClinicSuspended).toHaveBeenCalledWith('c1');
    expect(mockEmail.sendClinicReviewResult).not.toHaveBeenCalled();
  });

  it('should return 400 for an invalid action or a rejection without reason', async () => {
    expect(
      (
        await call('admin/clinicas/[id]/moderar', 'POST', {
          params: { id: 'c1' },
          body: { action: 'delete' },
        })
      ).status
    ).toBe(400);
    expect(
      (
        await call('admin/clinicas/[id]/moderar', 'POST', {
          params: { id: 'c1' },
          body: { action: 'reject' },
        })
      ).status
    ).toBe(400);
  });

  it('should set seats and map 422 below the seats in use', async () => {
    const res = await call('admin/clinicas/[id]/vagas', 'POST', {
      params: { id: 'c1' },
      body: { seatLimit: 8 },
    });
    expect((await res.json()).data.seatLimit).toBe(8);
    expect(
      (
        await call('admin/clinicas/[id]/vagas', 'POST', {
          params: { id: 'c1' },
          body: { seatLimit: 0 },
        })
      ).status
    ).toBe(400);
    mockService.setSeatLimit.mockRejectedValueOnce(
      new ClinicError(422, 'Já usa 3 vagas.')
    );
    expect(
      (
        await call('admin/clinicas/[id]/vagas', 'POST', {
          params: { id: 'c1' },
          body: { seatLimit: 2 },
        })
      ).status
    ).toBe(422);
  });
});

describe('cron /api/cron/clinic-access', () => {
  const cron = (auth?: string) =>
    call('cron/clinic-access', 'GET', {
      headers: auth ? { authorization: auth } : {},
    });

  it('should refuse without the secret or with a wrong one (401)', async () => {
    process.env.CRON_SECRET = 'segredo-de-teste';
    expect((await cron()).status).toBe(401);
    expect((await cron('Bearer errado')).status).toBe(401);
    expect(mockLife.runClinicAccessJob).not.toHaveBeenCalled();
  });

  it('should refuse when CRON_SECRET is not configured', async () => {
    delete process.env.CRON_SECRET;
    expect((await cron('Bearer ')).status).toBe(401);
  });

  it('should run the job with the right secret', async () => {
    process.env.CRON_SECRET = 'segredo-de-teste';
    const res = await cron('Bearer segredo-de-teste');
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual({
      reminders: 1,
      endNotices: 0,
      expiredInvites: 2,
    });
  });

  it('should skip the job when the flag is off', async () => {
    process.env.CRON_SECRET = 'segredo-de-teste';
    process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'false';
    expect((await (await cron('Bearer segredo-de-teste')).json()).data).toEqual(
      { skipped: true }
    );
    expect(mockLife.runClinicAccessJob).not.toHaveBeenCalled();
  });
});

describe('cover image (docs/specs/clinica-site, R2)', () => {
  const png = async () => {
    const sharp = (await import('sharp')).default;
    return sharp({
      create: { width: 40, height: 20, channels: 3, background: '#336699' },
    })
      .png()
      .toBuffer();
  };
  const upload = async (file: Blob | null) => {
    const { POST } = await import('@/app/api/painel/clinica/capa/route');
    const form = new FormData();
    if (file) form.append('cover', file, 'capa.png');
    return POST(
      new Request('http://localhost/api/painel/clinica/capa', {
        method: 'POST',
        headers: {
          'user-agent': 'jest',
          accept: '*/*',
          'accept-language': 'pt-BR',
        },
        body: form,
      }) as never
    );
  };

  it('should save a valid image and return the panel preview URL', async () => {
    const res = await upload(new Blob([await png()], { type: 'image/png' }));
    expect(res.status).toBe(200);
    expect(mockService.setCover).toHaveBeenCalledWith(
      'db-user-1',
      expect.any(Buffer)
    );
    expect((await res.json()).data.clinic.coverUrl).toMatch(
      /^\/api\/painel\/clinica\/capa\?v=/
    );
  });

  it('should return 400 without a file, for a non-image or a fake image', async () => {
    expect((await upload(null)).status).toBe(400);
    expect(
      (await upload(new Blob(['%PDF-1.4'], { type: 'application/pdf' }))).status
    ).toBe(400);
    expect(
      (await upload(new Blob(['not png'], { type: 'image/png' }))).status
    ).toBe(400);
    expect(mockService.setCover).not.toHaveBeenCalled();
  });

  it('should return 401 when not signed in and 403 for non-subscribers', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect(
      (await upload(new Blob([await png()], { type: 'image/png' }))).status
    ).toBe(401);
    mockAuth.mockResolvedValue({ userId: 'user_1' });
    mockAccess.mockResolvedValue({
      isAdmin: false,
      subscribed: false,
      viewAs: null,
    });
    expect(
      (await upload(new Blob([await png()], { type: 'image/png' }))).status
    ).toBe(403);
  });

  it('should remove the cover', async () => {
    const res = await call('painel/clinica/capa', 'DELETE');
    expect(res.status).toBe(200);
    expect(mockService.removeCover).toHaveBeenCalledWith('db-user-1');
  });

  it('should serve the public cover only for a visible clinic with the flag on', async () => {
    const get = (handle = 'clinica.fala') =>
      call('clinicas/capa/[handle]', 'GET', { params: { handle } });
    expect((await get()).status).toBe(404); // not visible or no cover
    mockService.getVisibleCoverKey.mockResolvedValueOnce(
      'clinics/c1/cover-x.webp'
    );
    const ok = await get();
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/webp');
    expect(ok.headers.get('cache-control')).toContain('public');
    expect((await get('../x')).status).toBe(404);
    process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'false';
    expect((await get()).status).toBe(404);
  });

  it('should save theme and services through the existing PUT', async () => {
    const res = await call('painel/clinica', 'PUT', {
      body: { ...validClinic, theme: 'ESMERALDA', services: ['FALA'] },
    });
    expect(res.status).toBe(200);
    expect(mockService.saveClinic).toHaveBeenCalledWith(
      'db-user-1',
      expect.objectContaining({ theme: 'ESMERALDA', services: ['FALA'] })
    );
    expect(
      (
        await call('painel/clinica', 'PUT', {
          body: { ...validClinic, theme: 'NEON' },
        })
      ).status
    ).toBe(400);
  });
});

describe('preview images /api/previa/clinica/[id]/[tipo]', () => {
  const get = (id = 'cabc1234567890', tipo = 'capa') =>
    call('previa/clinica/[id]/[tipo]', 'GET', { params: { id, tipo } });

  it('should return 401 when not signed in', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect((await get()).status).toBe(401);
  });

  it('should return 404 to anyone who is not the owner or an admin', async () => {
    mockService.previewAccess.mockResolvedValueOnce(null);
    expect((await get()).status).toBe(404);
    expect(mockS3Send).not.toHaveBeenCalled();
  });

  it('should serve the image privately to the owner or an admin', async () => {
    mockService.previewAccess.mockResolvedValueOnce({
      clinicId: 'cabc1234567890',
      isOwner: true,
    });
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('should return 404 for an unknown image type or malformed id (400-free, no probing)', async () => {
    expect((await get('cabc1234567890', 'outro')).status).toBe(404);
    expect((await get('../etc', 'capa')).status).toBe(404);
    expect(mockService.previewAccess).not.toHaveBeenCalled();
  });
});

describe('photos of the space (docs/specs/clinica-site, R6)', () => {
  const PHOTO_ID = '11111111-2222-3333-4444-555555555555';
  const png = async () => {
    const sharp = (await import('sharp')).default;
    return sharp({
      create: { width: 40, height: 30, channels: 3, background: '#557799' },
    })
      .png()
      .toBuffer();
  };
  const upload = async (file: Blob | null) => {
    const { POST } = await import('@/app/api/painel/clinica/fotos/route');
    const form = new FormData();
    if (file) form.append('foto', file, 'sala.png');
    return POST(
      new Request('http://localhost/api/painel/clinica/fotos', {
        method: 'POST',
        headers: {
          'user-agent': 'jest',
          accept: '*/*',
          'accept-language': 'pt-BR',
        },
        body: form,
      }) as never
    );
  };

  it('should add a photo and list it in the owner view', async () => {
    const res = await upload(new Blob([await png()], { type: 'image/png' }));
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.clinic.photos).toEqual([
      { id: PHOTO_ID, url: `/api/painel/clinica/fotos/${PHOTO_ID}` },
    ]);
  });

  it('should return 400 for no file or a fake image, 401 signed out and 422 over the limit', async () => {
    expect((await upload(null)).status).toBe(400);
    expect((await upload(new Blob(['x'], { type: 'image/png' }))).status).toBe(
      400
    );
    mockService.addSpacePhoto.mockRejectedValueOnce(
      new ClinicError(422, 'Até 4 fotos.')
    );
    expect(
      (await upload(new Blob([await png()], { type: 'image/png' }))).status
    ).toBe(422);
    mockAuth.mockResolvedValue({ userId: null });
    expect(
      (await upload(new Blob([await png()], { type: 'image/png' }))).status
    ).toBe(401);
  });

  it('should reorder photos, and refuse a bad list, a stale list or no login', async () => {
    const OTHER = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    const put = (body: unknown) =>
      call('painel/clinica/fotos', 'PUT', { body });
    expect((await put({ order: [OTHER, PHOTO_ID] })).status).toBe(200);
    expect(mockService.reorderSpacePhotos).toHaveBeenCalledWith('db-user-1', [
      OTHER,
      PHOTO_ID,
    ]);
    expect((await put({ order: [] })).status).toBe(400);
    expect((await put({ order: ['../x'] })).status).toBe(400);
    expect((await put({ order: [PHOTO_ID, PHOTO_ID] })).status).toBe(400);
    expect((await put({ order: [PHOTO_ID], extra: 1 })).status).toBe(400);
    mockService.reorderSpacePhotos.mockRejectedValueOnce(
      new ClinicError(409, 'As fotos mudaram.')
    );
    expect((await put({ order: [PHOTO_ID] })).status).toBe(409);
    mockAuth.mockResolvedValue({ userId: null });
    expect((await put({ order: [PHOTO_ID] })).status).toBe(401);
  });

  it('should remove a photo, and refuse malformed ids', async () => {
    const del = await call('painel/clinica/fotos/[photoId]', 'DELETE', {
      params: { photoId: PHOTO_ID },
    });
    expect(del.status).toBe(200);
    expect(mockService.removeSpacePhoto).toHaveBeenCalledWith(
      'db-user-1',
      PHOTO_ID
    );
    expect(
      (
        await call('painel/clinica/fotos/[photoId]', 'DELETE', {
          params: { photoId: '../x' },
        })
      ).status
    ).toBe(404);
  });

  it('should serve public photos only for a visible clinic', async () => {
    const get = () =>
      call('clinicas/fotos/[handle]/[photoId]', 'GET', {
        params: { handle: 'clinica.fala', photoId: PHOTO_ID },
      });
    expect((await get()).status).toBe(404);
    mockService.getVisibleSpacePhotoKey.mockResolvedValueOnce(
      'clinics/c1/photo-x.webp'
    );
    const ok = await get();
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/webp');
  });

  it('should accept photo ids in the preview image route', async () => {
    mockService.previewAccess.mockResolvedValueOnce({
      clinicId: 'cabc1234567890',
      isOwner: false,
    });
    const res = await call('previa/clinica/[id]/[tipo]', 'GET', {
      params: { id: 'cabc1234567890', tipo: `foto-${PHOTO_ID}` },
    });
    expect(res.status).toBe(200);
    expect(mockService.getPreviewImageKey).toHaveBeenCalledWith(
      'cabc1234567890',
      `foto-${PHOTO_ID}`
    );
  });
});

describe('short link clicks /api/painel/clinica/cliques (docs/specs/encurtador-perfil, R7)', () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
  });

  it('should return the clicks of the own clinic handle only', async () => {
    const res = await call('painel/clinica/cliques', 'GET');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect((await res.json()).data).toEqual({
      total: 0,
      porDia: [],
      origens: [],
    });
    expect(mockStats).toHaveBeenCalledWith('clinica.fala');
  });

  it('should return 404 without a clinic or with the clinics flag off', async () => {
    mockService.getOwnClinic.mockResolvedValueOnce(null);
    expect((await call('painel/clinica/cliques', 'GET')).status).toBe(404);
    process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'false';
    expect((await call('painel/clinica/cliques', 'GET')).status).toBe(404);
    expect(mockStats).not.toHaveBeenCalled();
  });

  it('should return 401 signed out and 403 for non-subscribers', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect((await call('painel/clinica/cliques', 'GET')).status).toBe(401);
    mockAuth.mockResolvedValue({ userId: 'user_1' });
    mockAccess.mockResolvedValue({
      isAdmin: false,
      subscribed: false,
      viewAs: null,
    });
    expect((await call('painel/clinica/cliques', 'GET')).status).toBe(403);
    expect(mockStats).not.toHaveBeenCalled();
  });

  it('should expose shortUrl in the owner view only with the short domain', async () => {
    const before = await (await call('painel/clinica', 'GET')).json();
    expect(before.data.clinic.shortUrl).toBeNull();
    process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
    const after = await (await call('painel/clinica', 'GET')).json();
    expect(after.data.clinic.shortUrl).toBe('https://almq.link/@clinica.fala');
  });
});

describe('clinic registration closed (the default, R13)', () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_CLINICS_OPEN;
  });

  it('should refuse a subscriber who is not an admin, on reads and writes', async () => {
    const read = await call('painel/clinica', 'GET');
    expect(read.status).toBe(403);
    expect((await read.json()).error).toBe(
      'O cadastro de clínicas ainda não está aberto.'
    );
    expect(
      (await call('painel/clinica', 'PUT', { body: validClinic })).status
    ).toBe(403);
    expect(mockService.saveClinic).not.toHaveBeenCalled();
  });

  it('should let an admin register without a subscription', async () => {
    mockAccess.mockResolvedValue({
      isAdmin: true,
      subscribed: false,
      viewAs: null,
    });
    expect((await call('painel/clinica', 'GET')).status).toBe(200);
  });

  it('should still let an invited professional answer her invitations', async () => {
    expect((await call('painel/convites-clinica', 'GET')).status).toBe(200);
  });
});
