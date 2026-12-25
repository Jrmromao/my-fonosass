/**
 * @jest-environment node
 */
// Clinic sections of the legal pages exist only with the clinics flag on
// (docs/specs/clinicas, R12), so production never describes them early.
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/components/layout/SharedNavbar', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/layout/LandingFooter', () => ({
  __esModule: true,
  default: () => null,
}));

describe('legal pages (R12)', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });
  const render = (clinics: boolean, path: string) => {
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
    process.env.NEXT_PUBLIC_CLINICS_ENABLED = clinics ? 'true' : 'false';
    let html = '';
    jest.isolateModules(() => {
      const React = require('react');
      const { renderToStaticMarkup } = require('react-dom/server');
      html = renderToStaticMarkup(React.createElement(require(path).default));
    });
    return html;
  };

  it.each(['@/app/privacidade/page', '@/app/termos/page', '@/app/lgpd/page'])(
    'should describe clinics in %s only with the flag on',
    (path) => {
      expect(render(true, path)).toMatch(/clínica/i);
      expect(render(false, path)).not.toMatch(/clínica/i);
    }
  );

  // The pages must keep describing what the clinic page and short link do.
  it('should cover the clinic page data, WhatsApp, images and the declaration', () => {
    const privacy = render(true, '@/app/privacidade/page');
    for (const text of [
      'responsável técnica',
      'fotos do espaço',
      'a conversa é com a clínica',
      'Upstash',
      'a capa e as fotos',
    ]) {
      expect(privacy).toContain(text);
    }
    const terms = render(true, '@/app/termos/page');
    expect(terms).toContain('autorizou a publicação');
    expect(terms).toContain('WhatsApp da clínica');
    expect(render(true, '@/app/lgpd/page')).toContain('fotos do espaço');
  });

  it('should describe short link counting only when the short domain is set', () => {
    delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
    expect(render(true, '@/app/privacidade/page')).not.toContain('Link curto');
    process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
    const privacy = render(true, '@/app/privacidade/page');
    expect(privacy).toContain('Link curto');
    expect(privacy).toContain('contamos o clique');
  });

  it('should list every key the site saves in the browser', () => {
    const cookies = render(true, '@/app/cookies/page');
    for (const key of [
      'almanaque:analytics-consent:v2',
      'almanaque:dashboard-theme',
      'roleta-sound',
      'roleta-nudge-dismissed',
    ]) {
      expect(cookies).toContain(key);
    }
  });
});
