/**
 * @jest-environment node
 */
// The public profile appears on the landing, in the plan features and in
// the legal pages only while NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED is on, so
// production never describes a feature it does not have.
/* eslint-disable @typescript-eslint/no-require-imports */

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// Site chrome (navbar with Clerk, footer) is not what these tests check.
jest.mock('@/components/layout/SharedNavbar', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/layout/LandingFooter', () => ({
  __esModule: true,
  default: () => null,
}));

const original = process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED;
afterEach(() => {
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = original;
});

/** Loads fresh modules with the flag set (React, RTL and the component together). */
function withFlag<T>(on: boolean, fn: () => T): T {
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = on ? 'true' : 'false';
  let out!: T;
  jest.isolateModules(() => {
    out = fn();
  });
  return out;
}

/** Server-renders a page or component, as in production, to HTML. */
function renderPage(on: boolean, path: string): string {
  return withFlag(on, () => {
    const React = require('react');
    const { renderToStaticMarkup } = require('react-dom/server');
    const Component = require(path).default;
    return renderToStaticMarkup(React.createElement(Component)) as string;
  });
}

const textOf = (html: string) =>
  html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const headings = (html: string) =>
  [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
    textOf(m[1]).trim()
  );

describe.each([true, false])('with the feature flag %p', (on) => {
  it('should list the profile in the plan features only when on', () => {
    const features = withFlag(
      on,
      () => require('@/lib/pricing').planFeatures() as string[]
    );
    for (const item of [
      'Perfil público',
      'por cidade',
      'Cartão de visita',
      'Para a família',
    ]) {
      expect(features.some((f) => f.includes(item))).toBe(on);
    }
  });

  it('should list the short link only with a short domain and the flag on', () => {
    const features = () =>
      withFlag(
        on,
        () => require('@/lib/pricing').planFeatures() as string[]
      ).join('\n');
    delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
    expect(features()).not.toContain('Link curto');
    process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
    expect(features().includes('Link curto almq.link/@seunome')).toBe(on);
    delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
  });

  it('should show the landing section only when on', () => {
    const text = textOf(
      renderPage(on, '@/components/landing/PublicProfileTeaser')
    );
    expect(text.includes('Seu perfil público')).toBe(on);
  });

  it('should describe the profile in the privacy policy only when on', () => {
    const text = textOf(renderPage(on, '@/app/privacidade/page'));
    expect(text.includes('Perfil público (opcional')).toBe(on);
    expect(text.includes('Publicar o seu perfil público')).toBe(on);
    expect(text.includes('Visitantes dos perfis públicos')).toBe(on);
  });

  it('should add a numbered "Perfil público" section to the terms only when on, keeping the numbering continuous', () => {
    const titles = headings(renderPage(on, '@/app/termos/page')).filter((h) =>
      /^\d+\. /.test(h)
    );
    expect(titles.some((h) => /^\d+\. Perfil público$/.test(h))).toBe(on);
    expect(titles.map((h) => Number(h.split('.')[0]))).toEqual(
      titles.map((_, i) => i + 1)
    );
    expect(titles).toHaveLength(on ? 13 : 12);
  });

  it('should mention the profile in the account deletion list only when on', () => {
    const text = textOf(renderPage(on, '@/app/lgpd/page'));
    expect(
      text.includes('Seu perfil público e a foto também são apagados')
    ).toBe(on);
  });
});

describe.each([true, false])('family search on the landing, flag %p', (on) => {
  it('should show the city search only when on', () => {
    const html = renderPage(on, '@/components/landing/FamilySearchStrip');
    expect(html.includes('role="search"')).toBe(on);
  });
});

describe('clinic administrator in the legal pages (clinica-papeis, R5)', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
  });
  afterAll(() => {
    delete process.env.NEXT_PUBLIC_CLINICS_ENABLED;
  });

  it('should say what an administrator sees and cannot do', () => {
    expect(textOf(renderPage(true, '@/app/termos/page'))).toContain(
      'A administradora edita contato'
    );
    expect(textOf(renderPage(true, '@/app/privacidade/page'))).toContain(
      'Administradoras não veem pagamentos'
    );
  });
});
