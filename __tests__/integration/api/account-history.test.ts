/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockAuth = jest.fn<() => Promise<{ userId: string | null }>>();
const mockList = jest.fn<(w: unknown, p: number) => Promise<unknown>>();
jest.mock('server-only', () => ({}));
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('@/lib/auth/dbUser', () => ({
  getOrCreateDbUser: async () => ({ id: 'user_me' }),
}));
jest.mock('@/lib/account/historyView', () => {
  const { z } = require('zod');
  return {
    historyQuerySchema: z
      .object({ page: z.coerce.number().int().min(1).default(1) })
      .strict(),
    getHistoryPage: (w: unknown, p: number) => mockList(w, p),
    hasClinicRelation: async () => false,
  };
});

import { GET } from '@/app/api/painel/historico/route';

// docs/specs/historico-conta, R2: own account only.

const call = (query = '') =>
  GET({ url: `http://x/api/painel/historico${query}` } as never);

beforeEach(() => {
  mockAuth.mockReset().mockResolvedValue({ userId: 'clerk_me' });
  mockList.mockReset().mockResolvedValue({
    items: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
});

describe('GET /api/painel/historico', () => {
  it('should return 401 without a session', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect((await call()).status).toBe(401);
    expect(mockList).not.toHaveBeenCalled();
  });

  it('should list only the signed-in account', async () => {
    expect((await call('?page=2')).status).toBe(200);
    expect(mockList).toHaveBeenCalledWith(
      { userId: 'user_me', clinicId: null },
      2
    );
  });

  it('should reject a user id or any other parameter', async () => {
    expect((await call('?userId=other')).status).toBe(400);
    expect(mockList).not.toHaveBeenCalled();
  });
});
