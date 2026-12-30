import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/activities/approval', () => ({
  guardAdmin: jest.fn(),
}));

const mockCount = jest.fn<(...args: unknown[]) => Promise<number>>();
const mockQueryRaw = jest.fn<(...args: unknown[]) => Promise<unknown[]>>();
const mockGroupBy = jest.fn<(...args: unknown[]) => Promise<unknown[]>>();
const mockFindMany = jest.fn<(...args: unknown[]) => Promise<unknown[]>>();

jest.mock('@/app/db', () => ({
  prisma: {
    user: { count: (...a: unknown[]) => mockCount(...a) },
    activity: {
      count: (...a: unknown[]) => mockCount(...a),
      groupBy: (...a: unknown[]) => mockGroupBy(...a),
      findMany: (...a: unknown[]) => mockFindMany(...a),
    },
    downloadHistory: {
      count: (...a: unknown[]) => mockCount(...a),
      groupBy: (...a: unknown[]) => mockGroupBy(...a),
    },
    kit: {
      // One kit with numbers and one nobody has opened yet.
      findMany: async () => [
        { id: 'k2', title: 'Novo', stats: [] },
        {
          id: 'k1',
          title: 'Sons do /s/',
          stats: [{ downloads: 3, views: 9, signups: 1 }],
        },
      ],
    },
    kitDailyStat: {
      aggregate: async () => ({ _sum: { downloads: 2 } }),
    },
    $queryRaw: (...a: unknown[]) => mockQueryRaw(...a),
  },
}));

const getStats = async () => {
  const { GET } = await import('@/app/api/admin/analytics/route');
  const res = await GET();
  return { status: res.status, body: await res.json() };
};

describe('GET /api/admin/analytics', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const { guardAdmin } = require('@/lib/activities/approval');
    guardAdmin.mockResolvedValue(null);
    mockCount.mockResolvedValue(0);
    mockQueryRaw.mockResolvedValue([]);
    mockGroupBy.mockResolvedValue([]);
    mockFindMany.mockResolvedValue([]);
  });

  it('refuses non-admins', async () => {
    const { guardAdmin } = require('@/lib/activities/approval');
    const { NextResponse } = require('next/server');
    guardAdmin.mockResolvedValue(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    );

    expect((await getStats()).status).toBe(403);
    expect(mockCount).not.toHaveBeenCalled();
  });

  it('has one bar per week and month, zero where nothing happened', async () => {
    const { body } = await getStats();

    expect(body.data.downloads.weekly).toHaveLength(12);
    expect(body.data.users.monthly).toHaveLength(6);
    expect(
      body.data.downloads.weekly.every((b: { count: number }) => b.count === 0)
    ).toBe(true);
    // Weeks start on Monday (Postgres date_trunc('week')).
    for (const b of body.data.downloads.weekly) {
      expect(new Date(b.start).getUTCDay()).toBe(1);
    }
  });

  it('places SQL buckets in the matching period', async () => {
    const { body: empty } = await getStats();
    const lastWeek = empty.data.downloads.weekly[11].start;
    mockQueryRaw
      .mockResolvedValueOnce([{ start: new Date(lastWeek), count: 7 }])
      .mockResolvedValueOnce([]);

    const { body } = await getStats();

    expect(body.data.downloads.weekly[11].count).toBe(7);
    expect(body.data.downloads.weekly[10].count).toBe(0);
  });

  it('reports no growth figure when last month had nothing', async () => {
    const { body } = await getStats();
    expect(body.data.downloads.growth).toBeNull();
    expect(body.data.users.growth).toBeNull();
  });

  it('names top activities and marks removed ones', async () => {
    mockGroupBy.mockImplementation(async (args: unknown) => {
      const by = (args as { by: string[] }).by[0];
      return by === 'activityId'
        ? [
            { activityId: 'a1', _count: { activityId: 9 } },
            { activityId: 'gone', _count: { activityId: 2 } },
          ]
        : [];
    });
    mockFindMany.mockResolvedValue([
      { id: 'a1', name: 'Caça-palavras', phoneme: 'R', type: 'SPEECH' },
    ]);

    const { body } = await getStats();

    expect(body.data.downloads.top).toEqual([
      {
        id: 'a1',
        name: 'Caça-palavras',
        phoneme: 'R',
        type: 'SPEECH',
        count: 9,
      },
      {
        id: 'gone',
        name: 'Atividade removida',
        phoneme: '',
        type: '',
        count: 2,
      },
    ]);
  });

  it('should count kit downloads, without saying who', async () => {
    mockCount.mockResolvedValue(0);
    mockGroupBy.mockResolvedValue([]);
    mockFindMany.mockResolvedValue([]);
    mockQueryRaw.mockResolvedValue([]);
    const { body } = await getStats();
    expect(body.data.kits).toEqual({
      downloadsThisMonth: 2,
      top: [
        {
          id: 'k1',
          title: 'Sons do /s/',
          downloads: 3,
          views: 9,
          signups: 1,
        },
        { id: 'k2', title: 'Novo', downloads: 0, views: 0, signups: 0 },
      ],
    });
  });
});
