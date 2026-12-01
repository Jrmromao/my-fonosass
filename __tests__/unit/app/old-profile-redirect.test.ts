import { describe, expect, it, jest } from '@jest/globals';

const mockRedirect = jest.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
jest.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}));

import OldProfilePage from '@/app/painel/profile/page';

const visit = (params: Record<string, string | string[] | undefined>) =>
  OldProfilePage({ searchParams: Promise.resolve(params) }).then(
    () => 'no redirect',
    (e: Error) => e.message.replace('NEXT_REDIRECT:', '')
  );

describe('/painel/profile (old URL)', () => {
  it('goes to /painel/perfil', async () => {
    expect(await visit({})).toBe('/painel/perfil');
  });

  it('keeps every query parameter (Stripe return, emails)', async () => {
    expect(await visit({ tab: 'assinatura', checkout: 'success' })).toBe(
      '/painel/perfil?tab=assinatura&checkout=success'
    );
  });

  it('keeps repeated parameters and encodes values', async () => {
    expect(await visit({ a: ['1', '2'], q: 'ç & x' })).toBe(
      '/painel/perfil?a=1&a=2&q=%C3%A7+%26+x'
    );
  });
});
