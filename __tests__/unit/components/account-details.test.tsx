import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

const mockReload = jest.fn(async () => undefined);
const mockOpenUserProfile = jest.fn();

jest.mock('@clerk/nextjs', () => ({
  useUser: () => ({
    user: {
      fullName: 'Maria Silva',
      primaryEmailAddress: { emailAddress: 'maria@example.com' },
      reload: mockReload,
    },
  }),
  useClerk: () => ({ openUserProfile: mockOpenUserProfile }),
}));
jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 'tok' }),
}));

import { AccountDetails } from '@/components/settings/AccountDetails';
import { AppToaster } from '@/components/ui/app-toaster';

const fetchMock = jest.fn<(...args: unknown[]) => Promise<{ ok: boolean }>>();

beforeEach(() => {
  jest.clearAllMocks();
  (global as unknown as { fetch: unknown }).fetch = fetchMock;
});

describe('AccountDetails', () => {
  it('shows the current name and email', () => {
    render(<AccountDetails />);
    expect(screen.getByText('Maria Silva')).toBeTruthy();
    expect(screen.getByText('maria@example.com')).toBeTruthy();
  });

  it('opens the Clerk account modal to change the email', () => {
    render(<AccountDetails />);
    fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
    expect(mockOpenUserProfile).toHaveBeenCalledTimes(1);
  });

  it('saves a new name through PUT /api/user/profile with the CSRF token', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    render(
      <>
        <AccountDetails />
        <AppToaster />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Nome completo'), {
      target: { value: '  Maria Souza  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(mockReload).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      { method: string; headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('/api/user/profile');
    expect(init.method).toBe('PUT');
    expect(init.headers['X-CSRF-Token']).toBe('tok');
    expect(JSON.parse(init.body)).toEqual({ fullName: 'Maria Souza' });
    // The real toaster: the message has to be on the screen.
    expect(await screen.findByText('Nome atualizado')).toBeTruthy();
  });

  it('rejects a name that is too short without calling the API', async () => {
    render(<AccountDetails />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Nome completo'), {
      target: { value: 'M' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /nome completo/i
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows an error and keeps editing when the API fails', async () => {
    fetchMock.mockResolvedValue({ ok: false });
    render(<AccountDetails />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Não foi possível salvar/
    );
    expect(mockReload).not.toHaveBeenCalled();
  });
});
