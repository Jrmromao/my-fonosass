/**
 * @jest-environment jsdom
 */
// Google refuses OAuth inside embedded browsers (Instagram, Facebook), so the
// button must not be offered there.
import GoogleButton, { OrDivider } from '@/components/auth/GoogleButton';
import { isInAppBrowser } from '@/lib/browser/inApp';
import { render, screen } from '@testing-library/react';

const INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0';
const FACEBOOK =
  'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0]';
const SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const useAgent = (ua: string) =>
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(ua);

afterEach(() => jest.restoreAllMocks());

const view = () =>
  render(
    <>
      <GoogleButton onClick={() => {}} disabled={false} loading={false} />
      <OrDivider />
    </>
  );

it('should recognise Instagram and Facebook, not Safari', () => {
  expect(isInAppBrowser(INSTAGRAM)).toBe(true);
  expect(isInAppBrowser(FACEBOOK)).toBe(true);
  expect(isInAppBrowser(SAFARI)).toBe(false);
});

it('should offer Google in a normal browser', () => {
  useAgent(SAFARI);
  view();
  expect(screen.getByRole('button', { name: /google/i })).toBeTruthy();
});

it('should replace Google with an explanation inside Instagram', () => {
  useAgent(INSTAGRAM);
  view();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByRole('separator')).toBeNull();
  expect(screen.getByText(/Use seu email/)).toBeTruthy();
});
