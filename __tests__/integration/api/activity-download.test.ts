import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn() }));

jest.mock('@/app/db', () => ({
  prisma: {
    freeSampleSelection: { findMany: jest.fn(async () => []) },
    user: { findUnique: jest.fn() },
    activity: { findUnique: jest.fn(), findMany: jest.fn() },
    subscription: { findUnique: jest.fn() },
    downloadHistory: { create: jest.fn() },
    activityDownloadStat: { upsert: jest.fn() },
  },
}));

jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: jest.fn() })),
  GetObjectCommand: jest.fn((input) => ({ input })),
}));

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(async () => 'https://s3.example.com/signed-url'),
}));

// The PDF itself is covered in __tests__/unit/lib/mergePdf.test.ts.
jest.mock('@/lib/files/mergePdf', () => ({
  mergeIntoPdf: jest.fn(async () => new Uint8Array([37, 80, 68, 70])),
}));
jest.mock('@/lib/files/s3Client', () => ({
  createS3Client: () => ({
    send: async (command: { input: { Key: string } }) => ({
      Body: { transformToByteArray: async () => command.input.Key },
    }),
  }),
}));

const mocks = () => ({
  auth: require('@clerk/nextjs/server').auth,
  prisma: require('@/app/db').prisma,
  getSignedUrl: require('@aws-sdk/s3-request-presigner').getSignedUrl,
});

const FILES = [1, 2, 3, 4].map((n) => ({
  id: `f${n}`,
  s3Key: `activities/p${n}.pdf`,
  fileType: 'application/pdf',
  sizeInBytes: 100,
}));

const setup = ({
  signedIn = true,
  role = 'USER',
  subscribed = false,
  status = 'PUBLISHED',
  activityId = 'act-1',
  files = FILES,
  exists = true,
  freeSampleIds = [] as string[],
} = {}) => {
  const { auth, prisma } = mocks();
  auth.mockResolvedValue({ userId: signedIn ? 'clerk-1' : null });
  prisma.user.findUnique.mockResolvedValue({ id: 'u1', role });
  prisma.activity.findUnique.mockResolvedValue(
    exists
      ? {
          id: activityId,
          name: 'Peixe',
          phoneme: 'B',
          type: 'SPEECH',
          status,
          files,
        }
      : null
  );
  prisma.subscription.findUnique.mockResolvedValue(
    subscribed
      ? { status: 'ACTIVE', tier: 'PRO', currentPeriodEnd: null }
      : null
  );
  prisma.activity.findMany.mockResolvedValue(
    freeSampleIds.map((id) => ({ id, name: id, files: [{ id: `${id}-img` }] }))
  );
};

const call = async (body: unknown = {}, id = 'act-1') => {
  const { POST } = await import('@/app/api/activities/[id]/download/route');
  return POST(
    new Request('http://localhost/api/activities/x/download', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  );
};

describe('POST /api/activities/[id]/download', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AWS_S3_BUCKET_NAME = 'fonosapp';
  });

  it('returns 401 when not signed in', async () => {
    setup({ signedIn: false });
    expect((await call()).status).toBe(401);
  });

  it('returns 400 for an invalid activity id', async () => {
    setup();
    expect((await call({}, '')).status).toBe(400);
  });

  it('returns 404 for a missing activity and for hidden drafts', async () => {
    setup({ exists: false });
    expect((await call()).status).toBe(404);
    setup({ status: 'DRAFT', subscribed: true });
    expect((await call()).status).toBe(404);
  });

  it('lets an admin download an unpublished activity', async () => {
    setup({ status: 'DRAFT', role: 'ADMIN' });
    expect((await call()).status).toBe(200);
  });

  it('returns 403 with requiresSubscription for a paid activity', async () => {
    setup();
    const res = await call();
    const json = await res.json();
    expect(res.status).toBe(403);
    expect(json.requiresSubscription).toBe(true);
    expect(mocks().prisma.downloadHistory.create).not.toHaveBeenCalled();
    expect(mocks().prisma.activityDownloadStat.upsert).not.toHaveBeenCalled();
  });

  it('lets a free user download a free sample, all pages as one PDF', async () => {
    setup({ freeSampleIds: ['act-1'] });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
  });

  it('returns one PDF for several pages, counted as ONE download', async () => {
    setup({ subscribed: true });
    const res = await call();
    const { prisma } = mocks();
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    const disposition = res.headers.get('Content-Disposition') ?? '';
    expect(disposition).toContain(
      'filename="Almanaque da Fala - Fonema B - Peixe.pdf"'
    );
    expect(prisma.downloadHistory.create).toHaveBeenCalledTimes(1);
    expect(prisma.downloadHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        activityId: 'act-1',
        fileName: 'Almanaque da Fala - Fonema B - Peixe.pdf',
        fileSize: 400,
      }),
    });
    expect(prisma.activityDownloadStat.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.activityDownloadStat.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ activityId: 'act-1', count: 1 }),
      })
    );
  });

  it('puts only the chosen pages in the PDF, in page order', async () => {
    setup({ subscribed: true });
    const { mergeIntoPdf } = require('@/lib/files/mergePdf');
    // Sent out of order on purpose.
    const res = await call({ fileIds: ['f3', 'f1'] });
    expect(res.status).toBe(200);
    const files = mergeIntoPdf.mock.calls[0][0] as { bytes: string }[];
    expect(files.map((f) => f.bytes)).toEqual([
      'activities/p1.pdf',
      'activities/p3.pdf',
    ]);
    expect(mocks().prisma.downloadHistory.create).toHaveBeenCalledTimes(1);
  });

  it('returns a signed url for one page, with the page in its name', async () => {
    setup({ subscribed: true });
    const res = await call({ fileIds: ['f2'] });
    const json = await res.json();
    const { prisma, getSignedUrl } = mocks();
    expect(res.status).toBe(200);
    expect(json.data.url).toBe('https://s3.example.com/signed-url');
    expect(json.data.fileName).toBe(
      'Almanaque da Fala - Fonema B - Peixe (página 2 de 4).pdf'
    );
    expect(getSignedUrl).toHaveBeenCalledTimes(1);
    expect(prisma.downloadHistory.create).toHaveBeenCalledTimes(1);
    expect(prisma.activityDownloadStat.upsert).toHaveBeenCalledTimes(1);
  });

  it('names a single-page activity without a page suffix', async () => {
    setup({ subscribed: true, files: [FILES[0]] });
    const json = await (await call()).json();
    expect(json.data.fileName).toBe('Almanaque da Fala - Fonema B - Peixe.pdf');
  });

  it('refuses a page that belongs to another activity', async () => {
    setup({ subscribed: true });
    const res = await call({ fileIds: ['f1', 'other-activity-file'] });
    expect(res.status).toBe(400);
    expect(mocks().prisma.downloadHistory.create).not.toHaveBeenCalled();
    expect(mocks().prisma.activityDownloadStat.upsert).not.toHaveBeenCalled();
  });

  it('ignores a malformed body and downloads every page', async () => {
    setup({ subscribed: true });
    const { POST } = await import('@/app/api/activities/[id]/download/route');
    const res = await POST(
      new Request('http://localhost/x', { method: 'POST', body: 'not json' }),
      { params: Promise.resolve({ id: 'act-1' }) }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
  });

  it('refuses more pages than the limit', async () => {
    setup({ subscribed: true });
    const res = await call({
      fileIds: Array.from({ length: 51 }, (_, i) => `f${i}`),
    });
    expect(res.status).toBe(400);
  });
});
