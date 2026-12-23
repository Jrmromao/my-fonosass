// Page editor routes: POST /api/admin/activities/[id]/pages (add one page)
// and POST .../pages/apply (removals + publish now / send to review).

const mockUpload = jest.fn();
const mockDelete = jest.fn();
const mockAudit = jest.fn();
const mockRefresh = jest.fn();

jest.mock('server-only', () => ({}));
jest.mock('@/app/db', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    activity: { findUnique: jest.fn(), update: jest.fn() },
    activityFile: { count: jest.fn() },
  },
}));
jest.mock('@clerk/nextjs/server', () => ({
  auth: jest.fn(async () => ({ userId: 'clerk-1' })),
}));
jest.mock('@/lib/security/securityMiddleware', () => ({
  SecurityMiddleware: {
    apply: jest.fn().mockResolvedValue({ success: true }),
  },
}));
jest.mock('@/lib/activities/pages', () => ({
  uploadActivityPage: (...a: unknown[]) => mockUpload(...a),
  deleteActivityPages: (...a: unknown[]) => mockDelete(...a),
}));
jest.mock('@/lib/audit/audit', () => ({
  AuditAction: { ACTIVITY_UPDATE: 'update', ADMIN_DENIED: 'denied' },
  recordAudit: (...a: unknown[]) => mockAudit(...a),
}));
jest.mock('@/lib/cache/publicPages', () => ({
  refreshPublicCatalogPages: () => mockRefresh(),
}));
jest.mock('@/lib/files/s3Client', () => ({ createS3Client: () => ({}) }));

import { POST as applyPageEdit } from '@/app/api/admin/activities/[id]/pages/apply/route';
import { POST as addPage } from '@/app/api/admin/activities/[id]/pages/route';
import { prisma } from '@/app/db';

const db = prisma as unknown as {
  user: { findUnique: jest.Mock };
  activity: { findUnique: jest.Mock; update: jest.Mock };
  activityFile: { count: jest.Mock };
};

const params = () => ({ params: Promise.resolve({ id: 'a1' }) });
const pageRequest = (removing: string[] = []) => {
  const fd = new FormData();
  fd.set(
    'file',
    new File([new Uint8Array(10)], '11.png', { type: 'image/png' })
  );
  removing.forEach((id) => fd.append('removing', id));
  return { formData: async () => fd } as never;
};
const jsonRequest = (body: unknown) => ({ json: async () => body }) as never;
const read = async (res: Response) => ({
  status: res.status,
  body: await res.json(),
});
const activityIs = (status: string) =>
  db.activity.findUnique.mockResolvedValue({ id: 'a1', status });
/** First count = all pages, second = pages matching removeFileIds. */
const pageCounts = (total: number, removable: number) =>
  db.activityFile.count
    .mockResolvedValueOnce(total)
    .mockResolvedValueOnce(removable);

beforeEach(() => {
  jest.clearAllMocks();
  db.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'ADMIN' });
  mockUpload.mockResolvedValue({ ok: true, fileId: 'new-1' });
  mockDelete.mockResolvedValue(0);
});

describe('POST /api/admin/activities/[id]/pages', () => {
  it('refuses an 11th page', async () => {
    activityIs('PUBLISHED');
    db.activityFile.count.mockResolvedValue(10);

    const res = await read(await addPage(pageRequest(), params()));

    expect(res.status).toBe(409);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('does not count pages being removed in the same edit', async () => {
    activityIs('PUBLISHED');
    db.activityFile.count.mockResolvedValue(9);

    const res = await read(await addPage(pageRequest(['f1']), params()));

    expect(res.body).toEqual({ success: true, data: { fileId: 'new-1' } });
    expect(db.activityFile.count.mock.calls[0][0].where).toEqual({
      activityId: 'a1',
      id: { notIn: ['f1'] },
    });
    expect(mockUpload).toHaveBeenCalledWith(
      expect.objectContaining({ activityId: 'a1', uploadedById: 'admin-1' })
    );
  });

  it('refuses archived activities', async () => {
    activityIs('ARCHIVED');

    expect((await addPage(pageRequest(), params())).status).toBe(409);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('refuses non-admins', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', role: 'USER' });
    activityIs('PUBLISHED');

    expect((await addPage(pageRequest(), params())).status).toBe(403);
    expect(mockUpload).not.toHaveBeenCalled();
  });
});

describe('POST /api/admin/activities/[id]/pages/apply', () => {
  it('"Publicar agora": removes pages, stays live, refreshes and audits', async () => {
    activityIs('PUBLISHED');
    pageCounts(11, 2);
    mockDelete.mockResolvedValue(2);

    const res = await read(
      await applyPageEdit(
        jsonRequest({
          removeFileIds: ['f1', 'f2'],
          addedCount: 1,
          sendToReview: false,
        }),
        params()
      )
    );

    expect(res.body).toEqual({
      success: true,
      data: { pages: 9, status: 'PUBLISHED' },
    });
    expect(mockDelete).toHaveBeenCalledWith('a1', ['f1', 'f2']);
    expect(db.activity.update).not.toHaveBeenCalled();
    expect(mockRefresh).toHaveBeenCalled();
    expect(mockAudit.mock.calls[0][0].metadata).toMatchObject({
      pagesAdded: 1,
      pagesRemoved: 2,
      sentToReview: false,
    });
  });

  it('"Enviar para revisão": takes the activity out of the library', async () => {
    activityIs('PUBLISHED');
    pageCounts(3, 0);

    const res = await read(
      await applyPageEdit(
        jsonRequest({ addedCount: 1, sendToReview: true }),
        params()
      )
    );

    expect(res.body.data.status).toBe('PENDING_REVIEW');
    expect(db.activity.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { status: 'PENDING_REVIEW', isPublic: false },
    });
  });

  it('refuses leaving a live activity without pages, before deleting', async () => {
    activityIs('PUBLISHED');
    pageCounts(1, 1);

    const res = await applyPageEdit(
      jsonRequest({ removeFileIds: ['f1'] }),
      params()
    );

    expect(res.status).toBe(409);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('refuses ending with more than 10 pages', async () => {
    activityIs('DRAFT');
    pageCounts(11, 0);

    expect((await applyPageEdit(jsonRequest({}), params())).status).toBe(409);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("undoing a failed edit leaves the activity's status alone", async () => {
    activityIs('PUBLISHED');
    pageCounts(4, 1);
    mockDelete.mockResolvedValue(1);

    const res = await read(
      await applyPageEdit(jsonRequest({ removeFileIds: ['new-1'] }), params())
    );

    expect(res.body.data).toEqual({ pages: 3, status: 'PUBLISHED' });
    expect(db.activity.update).not.toHaveBeenCalled();
  });

  it('refuses archived activities', async () => {
    activityIs('ARCHIVED');

    expect((await applyPageEdit(jsonRequest({}), params())).status).toBe(409);
  });

  it('rejects malformed input', async () => {
    expect(
      (await applyPageEdit(jsonRequest({ removeFileIds: 'f1' }), params()))
        .status
    ).toBe(400);
  });
});
