/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockFindMany = jest.fn<(args: any) => Promise<unknown[]>>();

jest.mock('@/app/db', () => ({
  prisma: {
    activity: {
      findMany: (args: unknown) => mockFindMany(args),
      count: async () => 0,
    },
  },
}));
jest.mock('@/lib/activities/approval', () => ({ requireAdmin: jest.fn() }));
jest.mock('@/services/PDFService', () => ({
  __esModule: true,
  default: { getInstance: () => ({}) },
}));
jest.mock('@/services/S3Service', () => ({
  __esModule: true,
  default: { getInstance: () => ({}) },
}));
jest.mock('@/lib/images/watermark', () => ({
  isWatermarkableImage: jest.fn(),
  watermarkImage: jest.fn(),
}));

import {
  getActivities,
  getActivitiesByPhoneme,
  getActivitiesByType,
} from '@/lib/actions/activity.action';

// Regression (OWASP 2026-12-25, H3): these server actions are callable without
// signing in, so they must return published, public data without S3 keys.

beforeEach(() => {
  mockFindMany.mockReset();
  mockFindMany.mockResolvedValue([]);
});

describe('public activity server actions', () => {
  const cases: [string, () => Promise<unknown>][] = [
    ['getActivities', () => getActivities({})],
    [
      'getActivitiesByPhoneme',
      () => getActivitiesByPhoneme({ phoneme: 'R' } as any),
    ],
    [
      'getActivitiesByType',
      () => getActivitiesByType({ type: 'SPEECH' } as any),
    ],
  ];

  it.each(cases)(
    '%s only queries published public activities without S3 keys',
    async (_name, call) => {
      await call();

      const args = mockFindMany.mock.calls[0][0];
      expect(args.where).toMatchObject({
        status: 'PUBLISHED',
        isPublic: true,
      });
      expect(args.where.OR).toBeUndefined();
      expect(args.include.files.select).toBeDefined();
      expect(args.include.files.select.s3Key).toBeUndefined();
      expect(args.include.files.select.s3Url).toBeUndefined();
    }
  );
});
