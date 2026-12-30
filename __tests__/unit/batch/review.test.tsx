/**
 * @jest-environment jsdom
 */
// The Revisão tab: one queue of everything pending (docs/specs/envio-em-lote).
import { ActivityReviewPanel } from '@/components/dashboard/ActivityReviewPanel';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

let mockToken: string | null = 't';
jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({
    csrfToken: mockToken,
    fetchCSRFToken: async () => 'fresh',
  }),
}));

const item = (id: string, name: string) => ({
  id,
  name: `A completar: ${name}`,
  description: 'A completar na revisão.',
  type: 'OTHER',
  phoneme: '',
  status: 'PENDING_REVIEW',
  createdAt: '2026-12-30T12:00:00.000Z',
  fromBatch: true,
  pageCount: 1,
  thumbnailUrl: `/${id}.jpg`,
});

let calls: {
  url: string;
  method: string;
  body?: string;
  token?: string;
}[] = [];
beforeEach(() => {
  mockToken = 't';
  calls = [];
  window.matchMedia = (() => ({
    matches: false,
  })) as unknown as typeof window.matchMedia;
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body as string,
      token: (init?.headers as Record<string, string>)?.['X-CSRF-Token'],
    });
    const sent =
      init?.method === 'PATCH' ? JSON.parse(init.body as string) : {};
    const data = url.endsWith('/pages')
      ? { pages: [] }
      : {
          name: sent.name ?? 'A completar: x',
          description: sent.description ?? 'A completar na revisão.',
          type: sent.category ? 'ANIMALS' : 'OTHER',
          phoneme: '',
        };
    return {
      ok: true,
      // Newest first, as the API sends it.
      json: async () => ({
        success: true,
        data,
        activities: [item('b', 'bolo'), item('a', 'sapo')],
      }),
    };
  }) as unknown as typeof fetch;
});

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ActivityReviewPanel />
    </QueryClientProvider>
  );
const title = () => screen.getByLabelText('Título') as HTMLInputElement;
const fill = () => {
  fireEvent.change(title(), { target: { value: 'Sapo' } });
  fireEvent.change(screen.getByLabelText('O que trabalha'), {
    target: { value: 'Sopro e movimento de língua.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Animais' }));
};
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const made = (method: string) => calls.filter((c) => c.method === method);
/** The activity open in step 2, from the highlighted row of the queue. */
const current = () =>
  document.querySelector('[aria-current="true"]')!.textContent;
const complete = async () => {
  open();
  await screen.findByLabelText('Título');
};

it('should join the sheets in the order they were tapped', async () => {
  open();
  await screen.findByLabelText('Título');
  press('Juntar páginas');
  press('bolo');
  press('sapo');
  press('Juntar em 1 atividade');
  await waitFor(() => expect(made('POST')).toHaveLength(1));
  expect(made('POST')[0].url).toBe('/api/admin/activities/merge');
  expect(JSON.parse(made('POST')[0].body!)).toEqual({ ids: ['b', 'a'] });
});

it('should start empty, say what is missing, and publish then move on', async () => {
  await complete();
  expect(current()).toContain('sapo');
  expect(title().value).toBe('');
  expect(
    screen.getByRole('button', {
      name: 'Falta: título, descrição e categoria',
    })
  ).toBeTruthy();
  fill();
  press('Publicar e ir para a próxima');
  await screen.findByText('1 de 2 publicadas');
  expect(current()).toContain('bolo');
  expect(made('POST')[0].url).toBe('/api/admin/activities/a/approve');
  expect(screen.getByText('“Sapo” publicada')).toBeTruthy();

  press('Desfazer');
  await screen.findByText('1 de 2 publicadas').catch(() => {});
  await screen.findByText('2 pendentes');
  expect(made('POST')[1].url).toBe('/api/admin/activities/a/undo-approval');
  expect(title().value).toBe('Sapo');
});

it('should keep what was typed when skipping', async () => {
  await complete();
  fireEvent.change(title(), { target: { value: 'Sapo' } });
  press('Pular');
  await waitFor(() => expect(made('PATCH')).toHaveLength(1));
  expect(made('PATCH')[0].url).toBe('/api/admin/activities/a');
  expect(JSON.parse(made('PATCH')[0].body!)).toEqual({ name: 'Sapo' });
  press(/^Sapo/);
  expect(title().value).toBe('Sapo');
});

it('should not write anything just by looking', async () => {
  await complete();
  press('Pular');
  expect(current()).toContain('bolo');
  expect(made('PATCH')).toHaveLength(0);
});

it('should keep it even when coming back before the save is answered', async () => {
  await complete();
  const answer = global.fetch;
  global.fetch = jest.fn((url: string, init?: RequestInit) =>
    init?.method === 'PATCH' ? new Promise(() => {}) : answer(url, init)
  ) as unknown as typeof fetch;
  fireEvent.change(title(), { target: { value: 'Sapo' } });
  press('Pular');
  press(/^Sapo/);
  expect(title().value).toBe('Sapo');
});

// Found in the browser: a quick click went out without the token and failed.
it('should wait for the security token when clicked before it arrives', async () => {
  mockToken = null;
  open();
  await screen.findByLabelText('Título');
  press('Juntar páginas');
  press('bolo');
  press('sapo');
  press('Juntar em 1 atividade');
  await waitFor(() => expect(made('POST')).toHaveLength(1));
  expect(made('POST')[0].token).toBe('fresh');
});

// Created with "Nova atividade": already filled in, only to check and publish.
it('should treat any pending activity alike, and not rewrite it', async () => {
  const single = {
    ...item('c', 'x'),
    name: 'Sapo pronto',
    description: '{"objetivo":"Soprar \\"forte\\""}',
    type: 'ANIMALS',
    fromBatch: false,
    author: 'Eliane',
  };
  const answer = global.fetch;
  global.fetch = jest.fn(async (url: string, init?: RequestInit) =>
    url.endsWith('/pending')
      ? {
          ok: true,
          json: async () => ({ success: true, activities: [single] }),
        }
      : answer(url, init)
  ) as unknown as typeof fetch;
  await complete();
  expect(screen.getByText(/Enviada por Eliane em 30\/12\/2026/)).toBeTruthy();
  expect(screen.getByText(/pronta/)).toBeTruthy();
  press('Publicar e ir para a próxima');
  await screen.findByText('1 atividade publicada');
  expect(made('PATCH')).toHaveLength(0);
  expect(made('POST')[0].url).toBe('/api/admin/activities/c/approve');
});

// The page banner would otherwise push "Publicar" below the fold.
it('should scroll to the queue on a large screen', async () => {
  window.matchMedia = (() => ({
    matches: true,
  })) as unknown as typeof window.matchMedia;
  const scroll = jest.fn();
  window.HTMLElement.prototype.scrollIntoView = scroll;
  await complete();
  expect(scroll).toHaveBeenCalledWith({ block: 'start' });
});
