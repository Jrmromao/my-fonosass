/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// GET /api/admin/releases: admin only, standard response shape.

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), init);
    }
  }
  return { NextResponse, NextRequest: Request };
});

const mockGuard = jest.fn<() => Promise<unknown>>();
jest.mock('@/lib/activities/approval', () => ({
  guardAdminActor: () => mockGuard(),
}));

const mockLoad = jest.fn<() => Promise<unknown[]>>();
jest.mock('@/lib/release/load', () => ({ loadReleases: () => mockLoad() }));
const mockAhead =
  jest.fn<(tag: string, sha: string) => Promise<number | null>>();
jest.mock('@/lib/release/buildInfo', () => ({
  currentCommit: () => 'abc1234',
  currentCommitFull: () => 'abc1234def5678',
  commitsAheadOfTag: (tag: string, sha: string) => mockAhead(tag, sha),
}));

jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const RELEASE = {
  id: '2026-12-04',
  title: 'Release 2026-12-04 (v0.1)',
  version: '0.1',
  summary: 'Gerado automaticamente.',
  sections: [{ title: 'Novidades', items: ['**site:** x (#1)'] }],
};

const get = async () => {
  const { GET } = await import('@/app/api/admin/releases/route');
  return GET();
};

describe('GET /api/admin/releases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGuard.mockResolvedValue({ dbUserId: 'admin-1' });
    mockLoad.mockResolvedValue([RELEASE]);
    mockAhead.mockResolvedValue(3);
  });

  it('returns the releases in the standard shape, never cached', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.json()).toEqual({
      success: true,
      data: {
        releases: [RELEASE],
        build: { version: '0.1', commit: 'abc1234', ahead: 3 },
      },
    });
  });

  it('returns the guard response for non-admins and does not read files', async () => {
    mockGuard.mockResolvedValue({
      response: new Response(JSON.stringify({ success: false }), {
        status: 403,
      }),
    });
    const res = await get();
    expect(res.status).toBe(403);
    expect(mockLoad).not.toHaveBeenCalled();
  });

  it('answers 500 with a short pt-BR message when reading fails', async () => {
    mockLoad.mockRejectedValue(new Error('disk'));
    const res = await get();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      success: false,
      error: 'Não foi possível carregar as novidades.',
    });
  });

  it('asks how far ahead of the latest version tag the running commit is', async () => {
    await get();
    expect(mockAhead).toHaveBeenCalledWith('v0.1', 'abc1234def5678');
  });

  it('skips the comparison when there is no release version', async () => {
    mockLoad.mockResolvedValue([]);
    const body = (await (await get()).json()) as {
      data: { build: { ahead: number | null } };
    };
    expect(mockAhead).not.toHaveBeenCalled();
    expect(body.data.build.ahead).toBeNull();
  });
});
