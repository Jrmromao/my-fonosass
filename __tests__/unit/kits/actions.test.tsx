/**
 * @jest-environment jsdom
 */
// R6: a visitor gets one action; sharing is for people who have the material.
import { KitActions } from '@/components/kits/KitActions';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

let mockSignedIn = false;
jest.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: mockSignedIn }),
}));
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/hooks/useActivityDownload', () => ({
  useActivityDownload: () => ({
    downloadActivity: jest.fn(),
    downloadingId: null,
    error: null,
  }),
}));

const show = () =>
  render(
    <KitActions
      slug="kit"
      title="Kit"
      url="https://exemplo.com/kit/kit"
      free={[{ id: 'a', name: 'Sapo' }]}
      all={null}
    />
  );
const share = () =>
  screen.queryByRole('button', { name: /Enviar para uma colega/ });

it('should offer a visitor only the account', () => {
  mockSignedIn = false;
  const { container } = show();
  expect(screen.getByRole('link', { name: /Criar conta grátis/ })).toBeTruthy();
  expect(share()).toBeNull();
  // The cookie banner only needs the taller offset with two buttons.
  expect(container.querySelector('[data-kit-bar]')).toBeNull();
  expect(container.querySelector('[data-bottom-bar]')).toBeTruthy();
});

it('should let a signed-in person send it to a colleague', () => {
  mockSignedIn = true;
  const { container } = show();
  expect(share()).toBeTruthy();
  expect(container.querySelector('[data-kit-bar]')).toBeTruthy();
});

it('should download the whole kit as one zip, in one click', async () => {
  mockSignedIn = true;
  URL.createObjectURL = jest.fn(() => 'blob:kit');
  URL.revokeObjectURL = jest.fn();
  const clicked = jest
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {});
  global.fetch = jest.fn(async () => ({
    ok: true,
    blob: async () => new Blob(['zip']),
    headers: { get: () => 'attachment; filename="Sons.zip"' },
  })) as unknown as typeof fetch;
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Baixar 1 atividade' }));
  await waitFor(() => expect(clicked).toHaveBeenCalled());
  expect(global.fetch).toHaveBeenCalledWith('/api/kits/kit/download', {
    method: 'POST',
  });
  expect((clicked.mock.contexts[0] as HTMLAnchorElement).download).toBe(
    'Sons.zip'
  );
});
