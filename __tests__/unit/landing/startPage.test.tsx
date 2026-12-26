/**
 * @jest-environment node
 */
// /comecar, the page Eliane shares on Instagram: one goal, no way out but the
// sign-up and the legal pages.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: unknown }) =>
    jest
      .requireActual<typeof import('react')>('react')
      .createElement('a', { href }, children as never),
}));

import StartLanding from '@/components/landing/StartLanding';
import { LIBRARY_PATH } from '@/lib/libraryUrl';

const free = {
  id: 'a1',
  title: 'Sapo',
  phoneme: 'S',
  subject: 'Fonema /s/',
  imageFileId: 'file1',
};
const html = (freePreview: (typeof free)[]) =>
  renderToStaticMarkup(createElement(StartLanding, { freePreview }));

it('should link only to sign-up and the legal pages', () => {
  const hrefs = [...html([free]).matchAll(/<a href="([^"]+)"/g)].map(
    (m) => m[1]
  );
  const signUp = `/cadastro?redirect_url=${encodeURIComponent(LIBRARY_PATH)}`;
  expect(new Set(hrefs)).toEqual(new Set([signUp, '/termos', '/privacidade']));
});

it('should show the free sheet and the price', () => {
  const page = html([free]);
  expect(page).toContain('/api/free-preview/file1');
  expect(page).toMatch(/29,00/);
  expect(page).toMatch(/299,00/);
});

it('should not promise free activities when there are none', () => {
  expect(html([])).not.toMatch(/atividades? grátis/);
});
