/**
 * @jest-environment node
 */
import { GET } from '@/app/api/library/gratis/route';

const mockAuth = jest.fn();
const mockAccess = jest.fn();
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('@/lib/auth/dbUser', () => ({
  getOrCreateDbUser: async () => ({ id: 'u1' }),
}));
jest.mock('@/lib/auth/viewAs', () => ({
  getEffectiveAccess: () => mockAccess(),
}));
jest.mock('@/lib/access', () => ({
  getFreeSamples: async () => [
    { id: 'a1', name: 'Sapo', phoneme: 'S', type: 'SPEECH', imageFileId: 'f' },
  ],
}));

beforeEach(() => {
  mockAuth.mockResolvedValue({ userId: 'clerk' });
  mockAccess.mockResolvedValue({ isAdmin: false, subscribed: false });
});

it('should give the free activities to someone without a plan', async () => {
  const res = await GET();
  expect(res.status).toBe(200);
  expect((await res.json()).data).toEqual([
    { id: 'a1', name: 'Sapo', subject: expect.stringContaining('/s/') },
  ]);
});

it('should give none to subscribers and admins, who have everything', async () => {
  mockAccess.mockResolvedValue({ isAdmin: false, subscribed: true });
  expect((await (await GET()).json()).data).toEqual([]);
});

it('should ask to sign in', async () => {
  mockAuth.mockResolvedValue({ userId: null });
  expect((await GET()).status).toBe(401);
});
