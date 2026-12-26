/**
 * @jest-environment node
 */
// Regression: on UAT the profile link and the family-sheet QR code pointed
// to production, because the base URL was hardcoded.
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

const loadSiteUrl = (value: string | undefined) => {
  const previous = process.env.NEXT_PUBLIC_APP_URL;
  if (value === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = value;
  let url = '';
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    url = require('@/lib/public-profile/ownerView').SITE_URL;
  });
  if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = previous;
  return url;
};

describe('SITE_URL', () => {
  it('should use the environment URL (UAT) without a trailing slash', () => {
    expect(loadSiteUrl('https://uat.almanaquedafala.com.br/')).toBe(
      'https://uat.almanaquedafala.com.br'
    );
  });

  it('should fall back to production when the variable is missing', () => {
    expect(loadSiteUrl(undefined)).toBe('https://www.almanaquedafala.com.br');
  });
});
