/**
 * @jest-environment jsdom
 */
// The kits page: open, view and delete from the list.
import { KitsPanel } from '@/components/kits/KitsPanel';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 't', fetchCSRFToken: jest.fn() }),
}));
jest.mock('@/lib/ui/notify', () => ({
  notify: { success: jest.fn(), error: jest.fn() },
}));

const kit = {
  id: 'kit1',
  slug: 'sapo',
  title: 'Kit do sapo',
  tip: '',
  ageRange: null,
  published: true,
  activities: [],
  views: 0,
  signups: 0,
  downloads: 0,
};

it('should delete a kit from the list after confirming', async () => {
  const calls: [string, RequestInit | undefined][] = [];
  let deleted = false;
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push([url, init]);
    if (init?.method === 'DELETE') deleted = true;
    return {
      ok: true,
      json: async () => ({ success: true, data: deleted ? [] : [kit] }),
    };
  }) as unknown as typeof fetch;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <KitsPanel />
    </QueryClientProvider>
  );
  await screen.findByText('Kit do sapo');
  expect(
    screen.getByRole('link', { name: /Kit do sapo/ }).getAttribute('href')
  ).toBe('/painel/kits/kit1');

  fireEvent.keyDown(
    screen.getByRole('button', { name: 'Mais opções de Kit do sapo' }),
    { key: 'Enter' }
  );
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Excluir' }));
  expect(calls.some(([, i]) => i?.method === 'DELETE')).toBe(false);
  fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));

  await waitFor(() =>
    expect(screen.getByText('Nenhum kit ainda')).toBeTruthy()
  );
  const [url, init] = calls.find(([, i]) => i?.method === 'DELETE')!;
  expect(url).toBe('/api/admin/kits/kit1');
  expect(init?.headers).toEqual({ 'X-CSRF-Token': 't' });
});
