/**
 * @jest-environment jsdom
 */
// Drag the page thumbnails into order (docs/specs/envio-em-lote, R8).
import { Stage } from '@/components/batch/Stage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/hooks/useCSRF', () => ({ useCSRF: () => ({ csrfToken: 't' }) }));

const page = (id: string) => ({
  id,
  name: `${id}.jpg`,
  fileType: 'image/jpeg',
  url: `/${id}.jpg`,
  thumbnailUrl: `/${id}.jpg`,
});
let ok = true;
let sent: unknown[] = [];

beforeEach(() => {
  ok = true;
  sent = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST')
      sent.push([url, JSON.parse(String(init.body))]);
    return {
      ok: init?.method === 'POST' ? ok : true,
      json: async () => ({
        success: ok,
        error: ok ? undefined : 'Falhou.',
        data: { pages: [page('a'), page('b'), page('c')] },
      }),
    };
  }) as unknown as typeof fetch;
});

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Stage id="act" />
    </QueryClientProvider>
  );
const thumb = (n: number) =>
  screen.getByRole('button', { name: new RegExp(`^Página ${n}`) });
const order = () =>
  Array.from(document.querySelectorAll('ol img')).map((i) =>
    i.getAttribute('src')
  );
const data = { setData: jest.fn() };

it('should move a page by dragging it onto another, and save', async () => {
  open();
  await screen.findByRole('button', { name: /^Página 3/ });
  fireEvent.dragStart(thumb(3), { dataTransfer: data });
  fireEvent.dragOver(thumb(1));
  fireEvent.drop(thumb(1));
  await waitFor(() => expect(order()).toEqual(['/c.jpg', '/a.jpg', '/b.jpg']));
  expect(sent).toEqual([
    ['/api/admin/activities/act/reorder', { ids: ['c', 'a', 'b'] }],
  ]);
});

it('should move a page with the arrow keys', async () => {
  open();
  await screen.findByRole('button', { name: /^Página 3/ });
  fireEvent.keyDown(thumb(1), { key: 'ArrowDown' });
  await waitFor(() => expect(order()).toEqual(['/b.jpg', '/a.jpg', '/c.jpg']));
});

it('should put the pages back when saving fails', async () => {
  ok = true;
  open();
  await screen.findByRole('button', { name: /^Página 3/ });
  ok = false;
  fireEvent.keyDown(thumb(1), { key: 'ArrowDown' });
  expect((await screen.findByRole('alert')).textContent).toBe('Falhou.');
  expect(order()).toEqual(['/a.jpg', '/b.jpg', '/c.jpg']);
});
