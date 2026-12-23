import { describe, expect, it, jest } from '@jest/globals';

const mockRedirect = jest.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
jest.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}));

import OldResourcesPage from '@/app/painel/resources/page';

const visit = (tab?: string | string[]) =>
  OldResourcesPage({ searchParams: Promise.resolve({ tab }) }).then(
    () => 'no redirect',
    (e: Error) => e.message.replace('NEXT_REDIRECT:', '')
  );

describe('/painel/resources (old URL)', () => {
  it.each([
    [undefined, '/painel/administracao'],
    ['review', '/painel/administracao?tab=revisao'],
    ['activities', '/painel/administracao?tab=atividades'],
    ['analytics', '/painel/administracao?tab=estatisticas'],
    ['ferramentas', '/painel/administracao?tab=ferramentas'],
    ['unknown', '/painel/administracao'],
    [['review', 'x'], '/painel/administracao'],
  ])('tab=%p goes to %s', async (tab, target) => {
    expect(await visit(tab)).toBe(target);
  });
});
