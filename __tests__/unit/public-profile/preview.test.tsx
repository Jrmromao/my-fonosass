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
import { InertPreview } from '@/components/public-profile/InertPreview';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const show = () => ProfilePreviewPage({ searchParams: Promise.resolve({}) });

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
  await expect(show()).rejects.toThrow('NEXT_REDIRECT:/entrar');
  expect(mockFindProfile).not.toHaveBeenCalled();
});

it('should read only the signed-in user profile', async () => {
  await expect(show()).rejects.toThrow('NEXT_NOT_FOUND');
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
  const page = await show();
  expect(page.props.profile.photoUrl).toContain(
    '/api/painel/perfil-publico/foto'
  );
});

it('should not be indexed', () => {
  expect(metadata.robots).toEqual({ index: false, follow: false });
});

describe('framing', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const config = require('../../../next.config.js');

  it('should allow only this site to frame only the preview', async () => {
    const rules: {
      source: string;
      headers: { key: string; value: string }[];
    }[] = await config.headers();
    const frame = rules.flatMap((r) =>
      r.headers
        .filter((h) => h.key === 'X-Frame-Options')
        .map((h) => [r.source, h.value])
    );
    expect(frame).toEqual([
      ['/(.*)', 'DENY'],
      ['/previa/perfil', 'SAMEORIGIN'],
      ['/previa/clinica/:id', 'SAMEORIGIN'],
      ['/previa/kit/:id', 'SAMEORIGIN'],
    ]);
  });
});

// Regression: a desktop scrollbar showed inside the phone and narrowed the page.
it('should hide the scrollbar inside the frame', () => {
  const css = renderToStaticMarkup(createElement(InertPreview));
  expect(css).toContain('scrollbar-width:none');
  expect(css).toContain('::-webkit-scrollbar{display:none}');
});
