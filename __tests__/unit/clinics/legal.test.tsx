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
});
