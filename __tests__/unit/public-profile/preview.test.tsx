/**
 * @jest-environment node
 */
// docs/specs/perfil-clinica-ux, R6: only the owner sees the preview.
const mockAuth = jest.fn();
const mockFindUser = jest.fn();
const mockFindProfile = jest.fn();

jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
jest.mock('@/app/db', () => ({
  prisma: {
    user: { findUnique: (a: unknown) => mockFindUser(a) },
    publicProfile: { findUnique: (a: unknown) => mockFindProfile(a) },
  },
}));
jest.mock('@/components/public-profile/ProfilePublicPage', () => ({
  ProfilePublicPage: () => null,
}));

import ProfilePreviewPage, { metadata } from '@/app/previa/perfil/page';

const original = process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED;
beforeEach(() => {
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
  mockAuth.mockReset().mockResolvedValue({ userId: 'user_clerk' });
  mockFindUser.mockReset().mockResolvedValue({ id: 'db_1' });
  mockFindProfile.mockReset().mockResolvedValue(null);
});
afterAll(() => {
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = original;
});

it('should send a visitor to sign in', async () => {
  mockAuth.mockResolvedValue({ userId: null });
  await expect(ProfilePreviewPage()).rejects.toThrow('NEXT_REDIRECT:/entrar');
  expect(mockFindProfile).not.toHaveBeenCalled();
});

it('should read only the signed-in user profile', async () => {
  await expect(ProfilePreviewPage()).rejects.toThrow('NEXT_NOT_FOUND');
  expect(mockFindUser).toHaveBeenCalledWith(
    expect.objectContaining({ where: { clerkUserId: 'user_clerk' } })
  );
  expect(mockFindProfile).toHaveBeenCalledWith({ where: { userId: 'db_1' } });
});

it('should show an unpublished profile with the owner photo route', async () => {
  mockFindProfile.mockResolvedValue({
    slug: 'ana.teste',
    photoKey: 'x/y/abc123.webp',
    published: false,
  });
  const page = await ProfilePreviewPage();
  expect(page.props.profile.photoUrl).toContain(
    '/api/painel/perfil-publico/foto'
  );
});

it('should not be indexed', () => {
  expect(metadata.robots).toEqual({ index: false, follow: false });
});
