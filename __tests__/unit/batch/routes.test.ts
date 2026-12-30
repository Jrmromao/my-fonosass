// docs/specs/envio-em-lote, R5 and R9.
import { type NextRequest, NextResponse } from 'next/server';

const mockSecurity = jest.fn();
const mockRequireAdmin = jest.fn();
const mockActivity = {
  findMany: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
  deleteMany: jest.fn(),
  updateMany: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
};
const mockFile = { update: jest.fn() };

jest.mock('@/lib/security/securityMiddleware', () => ({
  SecurityMiddleware: { apply: (...a: unknown[]) => mockSecurity(...a) },
}));
jest.mock('@/lib/activities/approval', () => ({
  ...jest.requireActual('@/lib/activities/approval'),
  requireAdmin: () => mockRequireAdmin(),
}));
jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn() }));
jest.mock('@/lib/audit/audit', () => ({
  AuditAction: {},
  recordAudit: jest.fn(),
}));
jest.mock('@/lib/cache/publicPages', () => ({
  refreshPublicCatalogPages: jest.fn(),
}));
// Getters: the mocks above are not initialised yet when this is hoisted.
jest.mock('@/app/db', () => ({
  prisma: {
    get activity() {
      return mockActivity;
    },
    get activityFile() {
      return mockFile;
    },
    $transaction: (run: (tx: unknown) => unknown) =>
      run({ activity: mockActivity, activityFile: mockFile }),
  },
}));

import { POST as approve } from '@/app/api/admin/activities/[id]/approve/route';
import { POST as undo } from '@/app/api/admin/activities/[id]/undo-approval/route';
import { POST as split } from '@/app/api/admin/activities/[id]/split/route';
import { POST as reorder } from '@/app/api/admin/activities/[id]/reorder/route';
import { POST as merge } from '@/app/api/admin/activities/merge/route';
import { AuthzError } from '@/lib/activities/approval';

const post = (body?: unknown) =>
  ({ json: async () => body }) as unknown as NextRequest;
const found = (id: string, pages: string[]) => ({
  id,
  files: pages.map((p) => ({ id: p })),
});

beforeEach(() => {
  jest.clearAllMocks();
  mockSecurity.mockResolvedValue({ success: true });
  mockRequireAdmin.mockResolvedValue({ dbUserId: 'admin' });
});

describe('merge', () => {
  it('should move the pages to the first activity, in the order asked', async () => {
    mockActivity.findMany.mockResolvedValue([
      found('a', ['a1']),
      found('b', ['b1', 'b2']),
    ]);
    const res = await merge(post({ ids: ['b', 'a'] }));
    expect(res.status).toBe(200);
    expect(
      mockFile.update.mock.calls.map(([c]) => [c.where.id, c.data])
    ).toEqual([
      ['b1', { activityId: 'b', position: 0 }],
      ['b2', { activityId: 'b', position: 1 }],
      ['a1', { activityId: 'b', position: 2 }],
    ]);
    expect(mockActivity.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['a'] } },
    });
  });

  it('should refuse what is not pending', async () => {
    mockActivity.findMany.mockResolvedValue([found('a', ['a1'])]);
    const res = await merge(post({ ids: ['a', 'published'] }));
    expect(res.status).toBe(409);
    // However it was created: pending and never published.
    const { where } = mockActivity.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ status: 'PENDING_REVIEW', reviewedAt: null });
    expect(where.fromBatch).toBeUndefined();
    expect(mockActivity.deleteMany).not.toHaveBeenCalled();
  });

  it('should refuse more than 10 pages', async () => {
    const pages = (p: string) => Array.from({ length: 6 }, (_, i) => p + i);
    mockActivity.findMany.mockResolvedValue([
      found('a', pages('a')),
      found('b', pages('b')),
    ]);
    expect((await merge(post({ ids: ['a', 'b'] }))).status).toBe(409);
    expect(mockFile.update).not.toHaveBeenCalled();
  });

  it('should validate the ids and the caller', async () => {
    expect((await merge(post({ ids: ['a'] }))).status).toBe(400);
    expect((await merge(post({ ids: ['a', 'a'] }))).status).toBe(400);
    mockRequireAdmin.mockRejectedValue(new AuthzError(403, 'no'));
    expect((await merge(post({ ids: ['a', 'b'] }))).status).toBe(403);
    mockSecurity.mockResolvedValue({
      success: false,
      response: NextResponse.json({}, { status: 401 }),
    });
    expect((await merge(post({ ids: ['a', 'b'] }))).status).toBe(401);
    expect(mockActivity.findMany).not.toHaveBeenCalled();
  });
});

describe('approve a batch activity', () => {
  const run = () => approve(post(), { params: Promise.resolve({ id: 'a' }) });
  const activity = {
    id: 'a',
    status: 'PENDING_REVIEW',
    fromBatch: true,
    name: 'A completar: sapo',
    description: 'A completar na revisão.',
    type: 'OTHER',
    phoneme: '',
  };

  it('should refuse while placeholders remain', async () => {
    mockActivity.findUnique.mockResolvedValue(activity);
    const res = await run();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(
      'Para aprovar falta: título, descrição, categoria.'
    );
    expect(mockActivity.update).not.toHaveBeenCalled();
  });

  it('should publish once completed', async () => {
    mockActivity.findUnique.mockResolvedValue({
      ...activity,
      name: 'Sapo',
      description: 'Sopro e movimento de língua.',
      type: 'ANIMALS',
    });
    expect((await run()).status).toBe(200);
    expect(mockActivity.update).toHaveBeenCalled();
  });
});

describe('undo an approval', () => {
  const run = () => undo(post(), { params: Promise.resolve({ id: 'a' }) });

  it('should only take back what this admin just published', async () => {
    mockActivity.updateMany.mockResolvedValue({ count: 1 });
    expect((await run()).status).toBe(200);
    const { where, data } = mockActivity.updateMany.mock.calls[0][0];
    expect(where).toMatchObject({
      status: 'PUBLISHED',
      reviewedById: 'admin',
    });
    expect(Date.now() - where.reviewedAt.gte.getTime()).toBeLessThan(601_000);
    expect(data).toMatchObject({ status: 'PENDING_REVIEW', isPublic: false });
  });

  it('should refuse later, and refuse non-admins', async () => {
    mockActivity.updateMany.mockResolvedValue({ count: 0 });
    expect((await run()).status).toBe(409);
    mockRequireAdmin.mockRejectedValue(new AuthzError(403, 'no'));
    expect((await run()).status).toBe(403);
  });
});

describe('split', () => {
  const run = () => split(post(), { params: Promise.resolve({ id: 'a' }) });
  const createdAt = new Date('2026-12-30T10:00:00Z');
  const page = (id: string) => ({
    id,
    name: `${id}.jpg`,
    createdAt,
    uploadedById: 'u1',
  });

  it('should give every page after the first its own activity again', async () => {
    mockActivity.findFirst.mockResolvedValue({
      files: [page('p1'), page('p2')],
    });
    mockActivity.create.mockResolvedValue({ id: 'new' });
    expect((await run()).status).toBe(200);
    expect(mockActivity.create).toHaveBeenCalledTimes(1);
    expect(mockActivity.create.mock.calls[0][0].data).toMatchObject({
      name: 'A completar: p2',
      status: 'PENDING_REVIEW',
      isPublic: false,
      fromBatch: true,
      createdAt,
    });
    expect(mockFile.update).toHaveBeenCalledWith({
      where: { id: 'p2' },
      data: { activityId: 'new', position: 0 },
    });
  });

  it('should refuse a single page or a published activity, and non-admins', async () => {
    mockActivity.findFirst.mockResolvedValue(null);
    expect((await run()).status).toBe(409);
    mockRequireAdmin.mockRejectedValue(new AuthzError(403, 'no'));
    expect((await run()).status).toBe(403);
    expect(mockActivity.create).not.toHaveBeenCalled();
  });
});

// Found with 217 uploads: these shared the 100 per 15 minutes of "general",
// also used up by page telemetry, and merging answered "Too many requests".
describe('rate limit', () => {
  it('should have its own allowance for reviewing activities', async () => {
    mockSecurity.mockResolvedValue({
      success: false,
      response: NextResponse.json({}, { status: 429 }),
    });
    const params = { params: Promise.resolve({ id: 'a' }) };
    await merge(post({ ids: ['a', 'b'] }));
    await split(post(), params);
    await undo(post(), params);
    expect(mockSecurity.mock.calls.map(([, c]) => c.rateLimitType)).toEqual([
      'adminContent',
      'adminContent',
      'adminContent',
    ]);
    const { rateLimiters } = jest.requireActual('@/lib/security/rateLimiter');
    // 217 activities, a few actions each, in one sitting.
    expect(rateLimiters.adminContent['config'].maxRequests).toBeGreaterThan(
      1000
    );
  });
});

describe('reorder pages', () => {
  const run = (ids: string[]) =>
    reorder(post({ ids }), { params: Promise.resolve({ id: 'a' }) });

  it('should number the pages in the order sent', async () => {
    mockActivity.findFirst.mockResolvedValue({
      files: [{ id: 'p1' }, { id: 'p2' }],
    });
    expect((await run(['p2', 'p1'])).status).toBe(200);
    expect(mockActivity.findFirst.mock.calls[0][0].where).toMatchObject({
      status: 'PENDING_REVIEW',
    });
    expect(
      mockFile.update.mock.calls.map(([c]) => [c.where.id, c.data.position])
    ).toEqual([
      ['p2', 0],
      ['p1', 1],
    ]);
  });

  // Seen in the local log: quick drags deadlocked updating the same rows.
  it('should lock the activity before touching its pages', async () => {
    mockActivity.findFirst.mockResolvedValue({
      files: [{ id: 'p1' }, { id: 'p2' }],
    });
    await run(['p2', 'p1']);
    expect(mockActivity.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a' } })
    );
    expect(mockActivity.update.mock.invocationCallOrder[0]).toBeLessThan(
      mockFile.update.mock.invocationCallOrder[0]
    );
  });

  it('should refuse other pages, published activities and non-admins', async () => {
    mockActivity.findFirst.mockResolvedValue({
      files: [{ id: 'p1' }, { id: 'p2' }],
    });
    expect((await run(['p1', 'other'])).status).toBe(409);
    expect((await run(['p1'])).status).toBe(400);
    mockActivity.findFirst.mockResolvedValue(null);
    expect((await run(['p1', 'p2'])).status).toBe(409);
    mockRequireAdmin.mockRejectedValue(new AuthzError(403, 'no'));
    expect((await run(['p1', 'p2'])).status).toBe(403);
    expect(mockFile.update).not.toHaveBeenCalled();
  });
});
