import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import React from 'react';

import { ActivityReviewPanel } from '@/components/dashboard/ActivityReviewPanel';

const json = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  } as Response);

const fetchMock = jest.fn<typeof fetch>();

const pending = (id: string, name: string) => ({
  id,
  name,
  phoneme: 'R',
  type: 'SPEECH',
  status: 'PENDING_REVIEW',
  createdAt: '2026-11-20T12:00:00.000Z',
  description: 'Descrição da atividade',
  author: 'Eliane',
  pageCount: 3,
  files: [],
});

const wrap = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ActivityReviewPanel />
    </QueryClientProvider>
  );
};

describe('ActivityReviewPanel', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    // jsdom has no matchMedia; the panel only uses it to scroll on phones.
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
    })) as unknown as typeof window.matchMedia;
  });

  it('shows who sent it, when, and how many pages', async () => {
    fetchMock.mockReturnValue(
      json({ success: true, activities: [pending('a1', 'Trava-línguas')] })
    );
    wrap();

    fireEvent.click(
      await screen.findByRole('button', { name: /Trava-línguas/ })
    );

    expect(screen.getByText('Eliane')).toBeTruthy();
    expect(screen.getByText('3 páginas')).toBeTruthy();
    expect(screen.getAllByText('20/11/2026').length).toBeGreaterThan(0);
  });

  it('after approving, opens the next pending activity', async () => {
    fetchMock.mockImplementation((url) =>
      String(url).endsWith('/approve')
        ? json({ success: true })
        : json({
            success: true,
            activities: [pending('a1', 'Primeira'), pending('a2', 'Segunda')],
          })
    );
    wrap();

    fireEvent.click(await screen.findByRole('button', { name: /Primeira/ }));
    // Desktop header and phone bar both render the buttons (CSS hides one).
    fireEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0]);

    expect((await screen.findByRole('status')).textContent).toContain(
      '“Primeira” foi publicada.'
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(
        'Segunda'
      )
    );
    expect(screen.getByText('Pendentes (1)')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/activities/a1/approve', {
      method: 'POST',
    });
  });

  it('asks before rejecting, and only rejects on confirm', async () => {
    fetchMock.mockImplementation((url) =>
      String(url).endsWith('/discard')
        ? json({ success: true })
        : json({ success: true, activities: [pending('a1', 'Primeira')] })
    );
    wrap();

    fireEvent.click(await screen.findByRole('button', { name: /Primeira/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Rejeitar' })[0]);

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('“Primeira” sai da fila de revisão');
    expect(
      fetchMock.mock.calls.some(([u]) => String(u).endsWith('/discard'))
    ).toBe(false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Rejeitar' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/activities/a1/discard',
        { method: 'POST' }
      )
    );
  });

  it('shows every page, not only the first', async () => {
    fetchMock.mockImplementation((url) =>
      String(url).endsWith('/pages')
        ? json({
            success: true,
            data: {
              pages: [1, 2, 3].map((n) => ({
                id: `p${n}`,
                name: `0${n}.png`,
                fileType: 'image/png',
                url: `https://s3/p${n}`,
                thumbnailUrl: `https://s3/p${n}`,
              })),
            },
          })
        : json({ success: true, activities: [pending('a1', 'Primeira')] })
    );
    wrap();

    fireEvent.click(await screen.findByRole('button', { name: /Primeira/ }));

    expect(await screen.findByText('Página 1 de 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver página 3' }));
    expect(screen.getByText('Página 3 de 3')).toBeTruthy();
    expect(
      (screen.getByAltText('Primeira, página 3') as HTMLImageElement).src
    ).toBe('https://s3/p3');
    fireEvent.click(screen.getByRole('button', { name: 'Página anterior' }));
    expect(screen.getByText('Página 2 de 3')).toBeTruthy();
  });

  it('says so when there is nothing to review', async () => {
    fetchMock.mockReturnValue(json({ success: true, activities: [] }));
    wrap();

    expect(await screen.findByText('Nada para revisar')).toBeTruthy();
  });
});
