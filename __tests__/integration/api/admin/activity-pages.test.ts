/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Page editor routes, end to end through the real code:
//   GET/POST /api/admin/activities/[id]/pages and POST .../pages/apply
// with the real lib/activities/pages.ts, file validation, image watermark
// (sharp) and PDF watermark (pdf-lib). Only the boundaries are faked: Clerk,
// the CSRF/rate-limit middleware, S3, and Prisma (a small in-memory store, so
// a multi-request edit runs like it does in the app).

jest.mock('server-only', () => ({}));
jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn() }));
jest.mock('@/lib/security/securityMiddleware', () => ({
  SecurityMiddleware: { apply: jest.fn() },
}));
jest.mock('@/lib/audit/audit', () => ({
  AuditAction: {
    ACTIVITY_UPDATE: 'admin.activity.update',
    ADMIN_DENIED: 'security.admin_denied',
  },
  recordAudit: jest.fn(),
}));
jest.mock('@/lib/cache/publicPages', () => ({
  refreshPublicCatalogPages: jest.fn(),
}));
jest.mock('@/lib/files/archive', () => ({ deleteObjects: jest.fn() }));
jest.mock('@/lib/files/preview', () => ({ deletePreviews: jest.fn() }));
jest.mock('@/lib/files/s3Client', () => ({ createS3Client: () => ({}) }));
// @aws-sdk/client-s3 is a stub in jest.config.js; the signed URL is fixed.
jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(async () => 'https://s3.test/signed'),
}));

// S3: objects kept in memory.
const mockS3Objects = new Map<string, { body: Buffer; type: string }>();
jest.mock('@/services/S3Service', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      uploadFile: async (key: string, body: Buffer, type: string) => {
        mockS3Objects.set(key, { body: Buffer.from(body), type });
        return { Location: `https://s3.test/${key}` };
      },
    }),
  },
}));

// Prisma: just what these routes use, over one in-memory activity.
interface FileRow {
  id: string;
  activityId: string;
  name: string;
  s3Key: string;
  fileType: string;
  sizeInBytes: number;
  createdAt: Date;
}
type IdFilter = string | { in?: string[]; notIn?: string[] };
const mockDb = {
  activity: null as null | { id: string; status: string; isPublic: boolean },
  files: [] as FileRow[],
  seq: 0,
};
const matchId = (id: string, f?: IdFilter) =>
  f === undefined
    ? true
    : typeof f === 'string'
      ? id === f
      : (!f.in || f.in.includes(id)) && (!f.notIn || !f.notIn.includes(id));
const filesWhere = (w: { activityId: string; id?: IdFilter; s3Key?: string }) =>
  mockDb.files.filter(
    (f) =>
      f.activityId === w.activityId &&
      matchId(f.id, w.id) &&
      (w.s3Key === undefined || f.s3Key === w.s3Key)
  );
jest.mock('@/app/db', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    activity: {
      findUnique: async ({
        where,
        select,
      }: {
        where: { id: string };
        select?: { files?: unknown };
      }) => {
        const a = mockDb.activity;
        if (!a || a.id !== where.id) return null;
        if (!select?.files) return { ...a };
        const files = [...mockDb.files]
          .filter((f) => f.activityId === a.id)
          .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime());
        return { ...a, files };
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(mockDb.activity!, data);
        return mockDb.activity;
      },
    },
    activityFile: {
      count: async ({ where }: { where: Parameters<typeof filesWhere>[0] }) =>
        filesWhere(where).length,
      findFirst: async ({
        where,
      }: {
        where: Parameters<typeof filesWhere>[0];
      }) => filesWhere(where)[0] ?? null,
      findMany: async ({
        where,
      }: {
        where: Parameters<typeof filesWhere>[0];
      }) => filesWhere(where),
      create: async ({ data }: { data: Omit<FileRow, 'id' | 'createdAt'> }) => {
        mockDb.seq += 1;
        const row = {
          ...data,
          id: `file-${mockDb.seq}`,
          createdAt: new Date(1_700_000_000_000 + mockDb.seq),
        };
        mockDb.files.push(row);
        return { id: row.id };
      },
      deleteMany: async ({
        where,
      }: {
        where: Parameters<typeof filesWhere>[0];
      }) => {
        const gone = new Set(filesWhere(where).map((f) => f.id));
        mockDb.files = mockDb.files.filter((f) => !gone.has(f.id));
        return { count: gone.size };
      },
    },
  },
}));

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
/* eslint-disable @typescript-eslint/no-require-imports -- after jest.mock */
const mocks = () => ({
  auth: require('@clerk/nextjs/server').auth as AsyncMock,
  security: require('@/lib/security/securityMiddleware').SecurityMiddleware
    .apply as AsyncMock,
  user: require('@/app/db').prisma.user.findUnique as AsyncMock,
  audit: require('@/lib/audit/audit').recordAudit as AsyncMock,
  refresh: require('@/lib/cache/publicPages')
    .refreshPublicCatalogPages as AsyncMock,
  deleteObjects: require('@/lib/files/archive').deleteObjects as AsyncMock,
});
const pagesRoute = () => require('@/app/api/admin/activities/[id]/pages/route');
const applyRoute = () =>
  require('@/app/api/admin/activities/[id]/pages/apply/route');
/* eslint-enable @typescript-eslint/no-require-imports */

const params = () => ({ params: Promise.resolve({ id: 'a1' }) });

let pngBytes: Buffer;
let pdfBytes: Buffer;
const pngPage = (name: string) =>
  new File([new Uint8Array(pngBytes)], name, { type: 'image/png' });
const pdfPage = (name: string) =>
  new File([new Uint8Array(pdfBytes)], name, { type: 'application/pdf' });

/** POST .../pages with one file (and the ids being removed in this edit). */
async function addPage(file: File | null, removing: string[] = []) {
  const fd = new FormData();
  if (file) fd.set('file', file);
  removing.forEach((id) => fd.append('removing', id));
  const res: Response = await pagesRoute().POST(
    { formData: async () => fd } as never,
    params()
  );
  return { status: res.status, body: await res.json() };
}
async function applyEdit(body: unknown) {
  const res: Response = await applyRoute().POST(
    { json: async () => body } as never,
    params()
  );
  return { status: res.status, body: await res.json() };
}
async function listPages() {
  const res: Response = await pagesRoute().GET({} as never, params());
  return { status: res.status, body: await res.json() };
}

const seedActivity = (status: string, pageNames: string[] = []) => {
  mockDb.activity = { id: 'a1', status, isPublic: status === 'PUBLISHED' };
  for (const name of pageNames) {
    mockDb.seq += 1;
    mockDb.files.push({
      id: `seed-${mockDb.seq}`,
      activityId: 'a1',
      name,
      s3Key: `a1/${name}`,
      fileType: name.endsWith('.pdf') ? 'application/pdf' : 'image/png',
      sizeInBytes: 1000,
      createdAt: new Date(1_600_000_000_000 + mockDb.seq),
    });
  }
};

beforeAll(async () => {
  // Real files, so content validation and the watermarks run for real.
  const sharp = (await import('sharp')).default;
  pngBytes = await sharp({
    create: { width: 300, height: 420, channels: 3, background: '#ffffff' },
  })
    .png()
    .toBuffer();
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  pdfBytes = Buffer.from(await pdf.save());
});

beforeEach(() => {
  jest.clearAllMocks();
  mockS3Objects.clear();
  mockDb.activity = null;
  mockDb.files = [];
  mockDb.seq = 0;
  const m = mocks();
  m.security.mockResolvedValue({ success: true });
  m.auth.mockResolvedValue({ userId: 'clerk-admin' });
  m.user.mockResolvedValue({ id: 'admin-1', role: 'ADMIN' });
  m.audit.mockResolvedValue(true);
  m.deleteObjects.mockResolvedValue([]);
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('GET /api/admin/activities/[id]/pages', () => {
  it('should return 401 when user is not authenticated', async () => {
    mocks().auth.mockResolvedValue({ userId: null });
    seedActivity('PUBLISHED', ['01.png']);

    expect((await listPages()).status).toBe(401);
  });

  it('should return 403 for a signed-in non-admin', async () => {
    mocks().user.mockResolvedValue({ id: 'u1', role: 'USER' });
    seedActivity('PUBLISHED', ['01.png']);

    expect((await listPages()).status).toBe(403);
  });

  it('should list pages in order, with thumbnails for images only', async () => {
    seedActivity('PUBLISHED', ['01.png', '02.pdf']);

    const res = await listPages();

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PUBLISHED');
    expect(
      res.body.data.pages.map((p: { name: string; thumbnailUrl: unknown }) => [
        p.name,
        p.thumbnailUrl,
      ])
    ).toEqual([
      ['01.png', 'https://s3.test/signed'],
      ['02.pdf', null],
    ]);
  });

  it('should return 404 for an unknown activity', async () => {
    expect((await listPages()).status).toBe(404);
  });
});

describe('POST /api/admin/activities/[id]/pages', () => {
  it('should return 401 when user is not authenticated', async () => {
    mocks().auth.mockResolvedValue({ userId: null });
    seedActivity('DRAFT');

    expect((await addPage(pngPage('01.png'))).status).toBe(401);
    expect(mockS3Objects.size).toBe(0);
  });

  it('should pass through a failed CSRF check without storing anything', async () => {
    mocks().security.mockResolvedValue({
      success: false,
      response: new Response(JSON.stringify({ error: 'CSRF' }), {
        status: 403,
      }),
    });
    seedActivity('DRAFT');

    expect((await addPage(pngPage('01.png'))).status).toBe(403);
    expect(mockS3Objects.size).toBe(0);
  });

  it('should return 400 when no file is sent', async () => {
    seedActivity('DRAFT');

    expect((await addPage(null)).status).toBe(400);
  });

  // Regression: these used to pass validation and only fail in the watermark
  // step, with a generic error.
  it('should return 400 with a clear message for text renamed .png', async () => {
    seedActivity('DRAFT');
    const fake = new File([Buffer.from('not an image')], 'x.png', {
      type: 'image/png',
    });

    const res = await addPage(fake);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'O conteúdo do arquivo não é um PNG válido. Exporte o arquivo de novo como PNG.'
    );
    expect(mockS3Objects.size).toBe(0);
    expect(mockDb.files).toHaveLength(0);
  });

  it('should return 400 for a PNG renamed .pdf', async () => {
    seedActivity('DRAFT');
    const fake = new File([new Uint8Array(pngBytes)], 'x.pdf', {
      type: 'application/pdf',
    });

    const res = await addPage(fake);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/não é um PDF válido/);
    expect(mockS3Objects.size).toBe(0);
  });

  it('should store a watermarked PNG page under the activity id', async () => {
    seedActivity('PUBLISHED', ['01.png']);

    const res = await addPage(pngPage('02.png'));

    expect(res.status).toBe(200);
    const key = mockDb.files[1].s3Key;
    expect(key).toMatch(/^a1\/[0-9a-f-]{36}-02\.png$/);
    const stored = mockS3Objects.get(key);
    expect(stored?.type).toBe('image/png');
    // Still a PNG, but not the uploaded bytes: the logo was burned in.
    expect(stored!.body.subarray(1, 4).toString()).toBe('PNG');
    expect(stored!.body.equals(pngBytes)).toBe(false);
    expect(mockDb.files.map((f) => f.name)).toEqual(['01.png', '02.png']);
    expect(mockDb.files[1]).toMatchObject({
      id: res.body.data.fileId,
      fileType: 'image/png',
      uploadedById: 'admin-1',
    });
  });

  it('should store a watermarked PDF page', async () => {
    seedActivity('DRAFT');

    const res = await addPage(pdfPage('01.pdf'));

    expect(res.status).toBe(200);
    const stored = mockS3Objects.get(mockDb.files[0].s3Key);
    expect(stored!.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(stored!.body.equals(pdfBytes)).toBe(false);
  });

  it('should accept 10 pages and refuse the 11th', async () => {
    seedActivity('DRAFT');

    for (let i = 1; i <= 10; i += 1) {
      const name = `${String(i).padStart(2, '0')}.png`;
      expect((await addPage(pngPage(name))).status).toBe(200);
    }
    const eleventh = await addPage(pngPage('11.png'));

    expect(eleventh.status).toBe(409);
    expect(eleventh.body.error).toMatch(/até 10 páginas/);
    expect(mockDb.files).toHaveLength(10);
    expect([...mockS3Objects.keys()].some((k) => k.endsWith('-11.png'))).toBe(
      false
    );
  });

  it('should keep two pages with the same file name apart', async () => {
    seedActivity('DRAFT');

    expect((await addPage(pngPage('01.png'))).status).toBe(200);
    expect((await addPage(pngPage('01.png'))).status).toBe(200);

    expect(mockDb.files.map((f) => f.name)).toEqual(['01.png', '01.png']);
    const [first, second] = mockDb.files.map((f) => f.s3Key);
    expect(first).not.toBe(second);
    expect(mockS3Objects.has(first)).toBe(true);
    expect(mockS3Objects.has(second)).toBe(true);
  });

  it('should refuse archived activities', async () => {
    seedActivity('ARCHIVED', ['01.png']);

    expect((await addPage(pngPage('02.png'))).status).toBe(409);
  });
});

describe('POST /api/admin/activities/[id]/pages/apply', () => {
  it('should return 401 when user is not authenticated', async () => {
    mocks().auth.mockResolvedValue({ userId: null });
    seedActivity('PUBLISHED', ['01.png']);

    expect((await applyEdit({ removeFileIds: [] })).status).toBe(401);
  });

  it('should return 400 for invalid input', async () => {
    seedActivity('PUBLISHED', ['01.png']);

    expect((await applyEdit({ removeFileIds: 'seed-1' })).status).toBe(400);
    expect((await applyEdit({ sendToReview: 'yes' })).status).toBe(400);
  });

  it('should swap a page on a full, published activity and keep it live', async () => {
    const names = Array.from({ length: 10 }, (_, i) => `p${i + 1}.png`);
    seedActivity('PUBLISHED', names);
    const first = mockDb.files[0];

    // The page being removed doesn't count, so a full activity can swap.
    expect((await addPage(pngPage('novo.png'), [first.id])).status).toBe(200);
    const res = await applyEdit({
      removeFileIds: [first.id],
      addedCount: 1,
      sendToReview: false,
    });

    expect(res.body).toEqual({
      success: true,
      data: { pages: 10, status: 'PUBLISHED' },
    });
    expect(mockDb.files.map((f) => f.name)).toEqual([
      ...names.slice(1),
      'novo.png',
    ]);
    expect(mockDb.activity).toMatchObject({
      status: 'PUBLISHED',
      isPublic: true,
    });
    expect(mocks().deleteObjects).toHaveBeenCalledWith(['a1/p1.png']);
    expect(mocks().refresh).toHaveBeenCalled();
    expect(mocks().audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.activity.update',
        targetId: 'a1',
        metadata: expect.objectContaining({
          pagesAdded: 1,
          pagesRemoved: 1,
          sentToReview: false,
        }),
      })
    );
  });

  it('should take a published activity out of the library when sent to review', async () => {
    seedActivity('PUBLISHED', ['01.png']);

    await addPage(pngPage('02.png'));
    const res = await applyEdit({ addedCount: 1, sendToReview: true });

    expect(res.body.data).toEqual({ pages: 2, status: 'PENDING_REVIEW' });
    expect(mockDb.activity).toMatchObject({
      status: 'PENDING_REVIEW',
      isPublic: false,
    });
  });

  it('should refuse to leave a live activity without pages, deleting nothing', async () => {
    seedActivity('PUBLISHED', ['01.png']);

    const res = await applyEdit({ removeFileIds: [mockDb.files[0].id] });

    expect(res.status).toBe(409);
    expect(mockDb.files).toHaveLength(1);
    expect(mocks().deleteObjects).not.toHaveBeenCalled();
  });

  it('should undo a failed edit by removing just the new pages', async () => {
    seedActivity('PUBLISHED', ['01.png']);
    const added = await addPage(pngPage('02.png'));

    const res = await applyEdit({ removeFileIds: [added.body.data.fileId] });

    expect(res.body.data).toEqual({ pages: 1, status: 'PUBLISHED' });
    expect(mockDb.files.map((f) => f.name)).toEqual(['01.png']);
  });

  it('should ignore page ids from another activity', async () => {
    seedActivity('DRAFT', ['01.png']);
    mockDb.files.push({ ...mockDb.files[0], id: 'other', activityId: 'a2' });

    const res = await applyEdit({ removeFileIds: ['other'] });

    expect(res.body.data.pages).toBe(1);
    expect(mockDb.files.some((f) => f.id === 'other')).toBe(true);
  });
});
