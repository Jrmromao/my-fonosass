/**
 * Regression (found by the UAT end-to-end test, 2026-12): on a phone's first
 * visit the cookie banner covered the fixed "Falar no WhatsApp" bar. Every
 * fixed bottom bar must be marked so the banner moves above it. The real
 * overlap is checked in a browser by __tests__/e2e-uat/public.spec.ts.
 */
import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), 'utf8');

describe('cookie banner and fixed bottom bars', () => {
  it.each([
    'components/clinics/ClinicPublicPage.tsx',
    'components/public-profile/ProfilePublicPage.tsx',
    'components/layout/MobileTabBar.tsx',
  ])('should mark the bottom bar in %s', (file) => {
    expect(read(file)).toContain('data-bottom-bar');
  });

  it('should lift the banner above a marked bar on phones', () => {
    expect(read('components/cookies/AnalyticsConsentBanner.tsx')).toContain(
      'max-md:[body:has([data-bottom-bar])_&]:bottom-'
    );
  });

  // Regression: the banner covered "Salvar" on the panel editors, on every
  // screen size.
  it('should lift the banner above the save bar', () => {
    expect(read('components/panel/SaveBar.tsx')).toContain('data-save-bar');
    const banner = read('components/cookies/AnalyticsConsentBanner.tsx');
    expect(banner).toContain('[body:has([data-save-bar])_&]:bottom-');
    expect(banner).toContain('max-md:[body:has([data-save-bar])_&]:!bottom-');
  });
});
