import { describe, expect, it } from '@jest/globals';

// next.config.js: the signed-in area moved from /dashboard to /painel.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const config = require('../../../next.config.js');

type Redirect = { source: string; destination: string; permanent: boolean };

/** Next.js-style match for the simple patterns used (":path*" only). */
function resolve(redirects: Redirect[], path: string): string | null {
  for (const r of redirects) {
    if (r.source.endsWith('/:path*')) {
      const base = r.source.slice(0, -'/:path*'.length);
      if (path === base || path.startsWith(base + '/')) {
        const rest = path.slice(base.length + 1);
        return r.destination.replace('/:path*', rest ? `/${rest}` : '');
      }
    } else if (path === r.source) {
      return r.destination;
    }
  }
  return null;
}

describe('next.config.js redirects', () => {
  it.each([
    ['/dashboard', '/painel'],
    ['/dashboard/biblioteca', '/painel/biblioteca'],
    ['/dashboard/biblioteca/fonema-r', '/painel/biblioteca/fonema-r'],
    ['/dashboard/perfil', '/painel/perfil'],
    ['/dashboard/onboarding', '/painel/boas-vindas'],
    ['/dashboard/subscribe', '/painel/assinar'],
    ['/dashboard/games', '/painel/biblioteca'],
    ['/sign-in', '/entrar'],
    ['/sign-in/factor-one', '/entrar/factor-one'],
    ['/sign-up', '/cadastro'],
    // Link in Clerk confirmation emails already sent.
    ['/sign-up/verificar', '/cadastro/verificar'],
  ])('%s -> %s', async (from, to) => {
    const redirects: Redirect[] = await config.redirects();
    expect(resolve(redirects, from)).toBe(to);
    expect(redirects.every((r) => r.permanent)).toBe(true);
  });

  it('leaves /painel and /consent-dashboard alone', async () => {
    const redirects: Redirect[] = await config.redirects();
    expect(resolve(redirects, '/painel')).toBeNull();
    expect(resolve(redirects, '/consent-dashboard')).toBeNull();
  });

  it('traces the upload assets for the /painel pages', () => {
    expect(Object.keys(config.outputFileTracingIncludes)).toContain(
      '/painel/**'
    );
  });
});
