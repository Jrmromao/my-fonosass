/**
 * @jest-environment jsdom
 */
// "Grátis este mês" at the top of the library, for people without a plan.
import { FreeShelf } from '@/components/library/FreeShelf';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockDownload = jest.fn();
jest.mock('@/hooks/useActivityDownload', () => ({
  useActivityDownload: () => ({
    downloadActivity: mockDownload,
    downloadingId: null,
    error: null,
  }),
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const show = (activities: unknown[]) => {
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ success: true, data: activities }),
  })) as unknown as typeof fetch;
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FreeShelf />
    </QueryClientProvider>
  );
};

it('should list the free activities of the month, ready to download', async () => {
  show([{ id: 'a1', name: 'Sapo', subject: 'Fonema /s/' }]);
  expect(
    await screen.findByRole('heading', { name: 'Grátis este mês' })
  ).toBeTruthy();
  expect(screen.getByText('Fonema /s/')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Baixar Sapo' }));
  expect(mockDownload).toHaveBeenCalledWith({ id: 'a1', name: 'Sapo' });
});

it('should show nothing when the server has none for this person', async () => {
  const { container } = show([]);
  await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  expect(container.textContent).toBe('');
});
