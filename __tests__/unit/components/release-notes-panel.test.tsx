import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { ReleaseNotesPanel } from '@/components/dashboard/ReleaseNotesPanel';

const RELEASES = [
  {
    id: '2026-12-17',
    title: 'Release 2026-12-17 (v0.2)',
    version: '0.2',
    summary: 'Gerado automaticamente.',
    sections: [{ title: 'Correções', items: ['**atividades:** blur (#63)'] }],
  },
  {
    id: '2026-12-03',
    title: 'Release 2026-12-03',
    version: null,
    summary: '',
    sections: [{ title: 'Novidades', items: ['**site:** copy (#62)'] }],
  },
];

const fetchMock = jest.fn<(...args: unknown[]) => Promise<unknown>>();

const renderPanel = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ReleaseNotesPanel />
    </QueryClientProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  (global as unknown as { fetch: unknown }).fetch = fetchMock;
});

describe('ReleaseNotesPanel', () => {
  it('shows the releases as a timeline, newest first, with a badge on the latest', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { releases: RELEASES } }),
    });
    renderPanel();

    const items = await screen.findAllByRole('listitem', {}, { timeout: 2000 });
    const dates = Array.from(document.querySelectorAll('time')).map((t) =>
      t.getAttribute('datetime')
    );
    expect(dates).toEqual(['2026-12-17', '2026-12-03']);
    expect(document.querySelector('ol')).not.toBeNull();
    expect(items.length).toBeGreaterThan(2);
    expect(screen.getAllByText('Mais recente')).toHaveLength(1);
    expect(screen.getByText('v0.2')).toBeTruthy();
    expect(screen.getByText('atividades:').tagName).toBe('STRONG');
    // The count headline was dropped: it repeated the section titles.
    expect(screen.queryByText('1 correção')).toBeNull();
    expect(screen.queryByText('1 novidade')).toBeNull();
    expect(screen.getByText('17 de dezembro de 2026')).toBeTruthy();
  });

  it('keeps the internal changes collapsed', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          releases: [
            {
              id: '2026-12-04',
              title: 'Release 2026-12-04',
              version: null,
              summary: '',
              sections: [{ title: 'Interno', items: ['tidy (abc1234)'] }],
            },
          ],
        },
      }),
    });
    renderPanel();
    await screen.findByText('Interno (1)');
    expect(screen.getByText('Interno (1)').closest('details')).not.toBeNull();
  });

  it('tells the admin how to create the first release when there are none', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { releases: [] } }),
    });
    renderPanel();
    expect(await screen.findByText(/Nenhuma release registrada/)).toBeTruthy();
  });

  it('shows an error when the request fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    renderPanel();
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Não foi possível carregar/
    );
  });

  it('shows the first 10 items of a long section and expands on request', async () => {
    const items = Array.from({ length: 25 }, (_, i) => `item ${i + 1}`);
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          releases: [
            {
              id: '2026-12-04',
              title: 'Release 2026-12-04 (v0.1)',
              version: '0.1',
              summary: '',
              sections: [{ title: 'Novidades', items }],
            },
          ],
        },
      }),
    });
    renderPanel();

    expect(await screen.findByText('item 10')).toBeTruthy();
    expect(screen.queryByText('item 11')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ver todos (25)' }));
    expect(screen.getByText('item 25')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Ver menos' }));
    expect(screen.queryByText('item 11')).toBeNull();
  });

  it('shows no button for a short section', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: { releases: RELEASES },
      }),
    });
    renderPanel();
    await screen.findByText('17 de dezembro de 2026');
    expect(screen.queryByRole('button', { name: /Ver todos/ })).toBeNull();
  });

  it('never cuts the hand-written Destaques at 10, but still cuts the others', async () => {
    const many = (prefix: string) =>
      Array.from({ length: 12 }, (_, i) => `${prefix} ${i + 1}`);
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          releases: [
            {
              id: '2026-12-04',
              title: 'Release 2026-12-04 (v0.1)',
              version: '0.1',
              summary: '',
              sections: [
                { title: 'Destaques', items: many('destaque') },
                { title: 'Novidades', items: many('novidade') },
              ],
            },
          ],
        },
      }),
    });
    renderPanel();

    expect(await screen.findByText('destaque 12')).toBeTruthy();
    expect(screen.getByText('novidade 10')).toBeTruthy();
    expect(screen.queryByText('novidade 11')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Ver todos/ })).toHaveLength(
      1
    );
  });
});
