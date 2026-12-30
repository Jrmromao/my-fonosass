/**
 * @jest-environment jsdom
 */
// Coming back from the batch upload, the cached (empty) queue must be reread.
import { ActivityReviewPanel } from '@/components/dashboard/ActivityReviewPanel';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

jest.mock('@/hooks/useCSRF', () => ({ useCSRF: () => ({ csrfToken: 't' }) }));

it('should read the queue again when opened, even if just cached', async () => {
  // jsdom has no matchMedia; the form uses it before focusing.
  window.matchMedia = (() => ({
    matches: false,
  })) as unknown as typeof window.matchMedia;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      success: true,
      activities: [
        {
          id: 'a1',
          name: 'Recém-enviada',
          phoneme: '',
          type: 'OTHER',
          status: 'PENDING_REVIEW',
          createdAt: '2026-12-30T12:00:00.000Z',
          description: 'x',
        },
      ],
    }),
  }) as unknown as typeof fetch;
  const client = new QueryClient();
  client.setQueryData(['admin-pending-activities'], []);
  render(
    <QueryClientProvider client={client}>
      <ActivityReviewPanel />
    </QueryClientProvider>
  );
  expect(
    await screen.findByRole('button', { name: /^Recém-enviada/ })
  ).toBeTruthy();
});
