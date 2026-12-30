/**
 * @jest-environment node
 */
// One zip with a folder for the kit, and one count per kit download.
import { POST } from '@/app/api/kits/[slug]/download/route';
import type { NextRequest } from 'next/server';
import { unzipSync } from 'fflate';

const mockAccess = jest.fn();
const mockAuth = jest.fn();
const mockKit = jest.fn();
const mockHistory = jest.fn();
const mockCount = jest.fn();
let mockAdmin = false;

jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('@/lib/features', () => ({ isKitsEnabled: () => true }));
jest.mock('@/lib/security/securityMiddleware', () => ({
  SecurityMiddleware: { apply: async () => ({ success: true }) },
}));
jest.mock('@/lib/auth/dbUser', () => ({
  getOrCreateDbUser: async () => ({ id: 'u1' }),
}));
jest.mock('@/lib/auth/viewAs', () => ({
  getEffectiveAccess: () => mockAccess(),
}));
jest.mock('@/lib/access', () => ({
  getFreeSamples: async () => [{ id: 'free1' }],
}));
jest.mock('@/app/db', () => ({
  prisma: {
    kit: { findFirst: (...a: unknown[]) => mockKit(...a) },
    downloadHistory: { create: (a: unknown) => mockHistory(a) },
  },
}));
jest.mock('@/lib/stats/downloadStats', () => ({
  recordAnonymousDownload: jest.fn(),
}));
jest.mock('@/lib/kits/service', () => ({
  countKit: (...a: unknown[]) => mockCount(...a),
}));
jest.mock('@/lib/files/mergePdf', () => ({
  mergeIntoPdf: async () => new Uint8Array([9]),
}));
jest.mock('@/lib/files/s3Client', () => ({
  createS3Client: () => ({
    send: async () => ({
      Body: Object.assign(
        (async function* () {
          yield new Uint8Array([1, 2]);
        })(),
        { transformToByteArray: async () => new Uint8Array([1, 2]) }
      ),
    }),
  }),
}));

const activity = (id: string, name: string, files: number) => ({
  activity: {
    id,
    name,
    files: Array.from({ length: files }, (_, i) => ({
      s3Key: `${id}/${i}`,
      fileType: 'image/jpeg',
      sizeInBytes: 2,
    })),
  },
});
const call = () =>
  POST({} as NextRequest, { params: Promise.resolve({ slug: 'sons-s' }) });
const names = async (res: Response) =>
  Object.keys(unzipSync(new Uint8Array(await res.arrayBuffer())));

beforeEach(() => {
  jest.clearAllMocks();
  mockAdmin = false;
  mockAuth.mockResolvedValue({ userId: 'clerk' });
  mockAccess.mockImplementation(async () => ({
    isAdmin: mockAdmin,
    subscribed: true,
  }));
  mockKit.mockResolvedValue({
    title: 'Sons do /s/',
    items: [activity('free1', 'Sapo', 1), activity('a2', 'Trilha', 3)],
  });
});

it('should zip the whole kit in a folder, one file per activity', async () => {
  const res = await call();
  expect(res.status).toBe(200);
  expect(res.headers.get('Content-Type')).toBe('application/zip');
  expect(res.headers.get('Content-Disposition')).toContain('.zip');
  expect(await names(res)).toEqual([
    'Sons do s/01 - Sapo.jpg',
    'Sons do s/02 - Trilha.pdf',
  ]);
  expect(mockHistory).toHaveBeenCalledTimes(2);
  expect(mockCount).toHaveBeenCalledWith('sons-s', 'downloads');
  expect(mockCount).toHaveBeenCalledTimes(1);
});

it('should give only the free ones without a plan', async () => {
  mockAccess.mockResolvedValue({ isAdmin: false, subscribed: false });
  expect(await names(await call())).toEqual(['Sons do s/01 - Sapo.jpg']);
});

it('should not count the team testing its own kit', async () => {
  mockAdmin = true;
  await call();
  expect(mockCount).not.toHaveBeenCalled();
});

it('should refuse signed out, unknown kits and nothing to give', async () => {
  mockAuth.mockResolvedValue({ userId: null });
  expect((await call()).status).toBe(401);
  mockAuth.mockResolvedValue({ userId: 'clerk' });
  mockKit.mockResolvedValue(null);
  expect((await call()).status).toBe(404);
  mockAccess.mockResolvedValue({ isAdmin: false, subscribed: false });
  mockKit.mockResolvedValue({
    title: 'x',
    items: [activity('a2', 'Trilha', 1)],
  });
  expect((await call()).status).toBe(403);
  expect(mockCount).not.toHaveBeenCalled();
});
