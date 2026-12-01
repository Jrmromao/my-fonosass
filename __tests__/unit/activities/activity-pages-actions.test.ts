import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Create flow server actions (lib/actions/activity.action.ts): pages are
// added one request each to the caller's own new draft, up to 10, and the
// draft then enters review. Page processing itself is lib/activities/pages.ts.

const mockUploadFile = jest.fn(async () => ({ Location: 'https://s3/x' }));

jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn() }));
jest.mock('@/app/db', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    activity: {
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    activityFile: { findFirst: jest.fn(), create: jest.fn() },
  },
}));
jest.mock('@/services/S3Service', () => ({
  __esModule: true,
  default: { getInstance: () => ({ uploadFile: mockUploadFile }) },
}));
jest.mock('@/services/PDFService', () => ({
  __esModule: true,
  default: { getInstance: () => ({}) },
}));
jest.mock('@/lib/images/watermark', () => ({
  isWatermarkableImage: (t: string) => t === 'image/png' || t === 'image/jpeg',
  watermarkImage: async (b: Buffer) => b,
}));
jest.mock('@/lib/security/fileValidation', () => ({
  fileUploadRateLimiter: { canUpload: () => ({ allowed: true }) },
  validateFile: (f: File) => ({ valid: true, sanitizedFilename: f.name }),
  validateFileContentAsync: async () => ({ valid: true }),
}));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

// jsdom's File has no arrayBuffer(); Node's (production) does.
if (!('arrayBuffer' in File.prototype)) {
  Object.defineProperty(File.prototype, 'arrayBuffer', {
    value(this: File) {
      return new Promise<ArrayBuffer>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(this);
      });
    },
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any -- jest mocks */
const db = (): any => require('@/app/db').prisma;
const signedInAs = (role: 'ADMIN' | 'USER') => {
  (require('@clerk/nextjs/server').auth as any).mockResolvedValue({
    userId: 'clerk-1',
  });
  db().user.findUnique.mockResolvedValue({ id: 'u1', role });
};
/* eslint-enable @typescript-eslint/no-explicit-any */

const png = (name = '01.png', size = 1000) =>
  new File([new Uint8Array(size)], name, { type: 'image/png' });
const pageForm = (file: File, activityId = 'act-1') => {
  const fd = new FormData();
  fd.set('activityId', activityId);
  fd.set('file', file);
  return fd;
};
const draftWithPages = (files: number) =>
  db().activity.findFirst.mockResolvedValue({
    id: 'act-1',
    _count: { files },
  });

beforeEach(() => {
  jest.clearAllMocks();
  signedInAs('ADMIN');
  db().activityFile.findFirst.mockResolvedValue(null);
  db().activityFile.create.mockResolvedValue({ id: 'file-1' });
});

describe('addActivityPage', () => {
  it('stores page 10 (watermarked, under the activity id)', async () => {
    const { addActivityPage } = await import('@/lib/actions/activity.action');
    draftWithPages(9);

    expect(await addActivityPage(pageForm(png('10.png')))).toEqual({
      success: true,
    });
    expect(mockUploadFile).toHaveBeenCalledWith(
      'act-1/10.png',
      expect.anything(),
      'image/png'
    );
    expect(db().activityFile.create.mock.calls[0][0].data).toMatchObject({
      activityId: 'act-1',
      s3Key: 'act-1/10.png',
      fileType: 'image/png',
      uploadedById: 'u1',
    });
  });

  it('refuses an 11th page', async () => {
    const { addActivityPage } = await import('@/lib/actions/activity.action');
    draftWithPages(10);

    const result = await addActivityPage(pageForm(png('11.png')));

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/até 10 páginas/);
    expect(mockUploadFile).not.toHaveBeenCalled();
  });

  it("only adds to the caller's own, not yet reviewed draft", async () => {
    const { addActivityPage } = await import('@/lib/actions/activity.action');
    db().activity.findFirst.mockResolvedValue(null);

    expect((await addActivityPage(pageForm(png()))).success).toBe(false);
    expect(db().activity.findFirst.mock.calls[0][0].where).toEqual({
      id: 'act-1',
      createdById: 'u1',
      status: 'DRAFT',
      reviewedAt: null,
    });
  });

  it('refuses pages over 4 MB, duplicate names and GIFs', async () => {
    const { addActivityPage } = await import('@/lib/actions/activity.action');
    draftWithPages(0);

    expect(
      (await addActivityPage(pageForm(png('big.png', 4 * 1024 * 1024)))).error
    ).toMatch(/até 4 MB/);

    db().activityFile.findFirst.mockResolvedValueOnce({ id: 'f1' });
    expect((await addActivityPage(pageForm(png('01.png')))).error).toMatch(
      /Já existe/
    );

    const gif = new File([new Uint8Array(10)], 'x.gif', { type: 'image/gif' });
    expect((await addActivityPage(pageForm(gif))).success).toBe(false);

    expect(mockUploadFile).not.toHaveBeenCalled();
  });

  it('refuses non-admins', async () => {
    const { addActivityPage } = await import('@/lib/actions/activity.action');
    signedInAs('USER');
    draftWithPages(0);

    expect((await addActivityPage(pageForm(png()))).success).toBe(false);
    expect(mockUploadFile).not.toHaveBeenCalled();
  });
});

describe('submitActivityForReview', () => {
  it('moves the draft to PENDING_REVIEW, conditional on its status', async () => {
    const { submitActivityForReview } = await import(
      '@/lib/actions/activity.action'
    );
    draftWithPages(10);
    db().activity.updateMany.mockResolvedValue({ count: 1 });

    expect(await submitActivityForReview('act-1')).toEqual({ success: true });
    expect(db().activity.updateMany).toHaveBeenCalledWith({
      where: { id: 'act-1', status: 'DRAFT', reviewedAt: null },
      data: { status: 'PENDING_REVIEW' },
    });
  });

  it("refuses someone else's or an already reviewed activity", async () => {
    const { submitActivityForReview } = await import(
      '@/lib/actions/activity.action'
    );
    db().activity.findFirst.mockResolvedValue(null);

    expect((await submitActivityForReview('act-1')).success).toBe(false);
    expect(db().activity.updateMany).not.toHaveBeenCalled();
  });
});
