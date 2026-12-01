import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import React from 'react';

// "Sair" in the account menu asks first (X.com style) and only signs out on
// confirm.

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
const mockSignOut: AsyncMock = jest.fn();
const mockPush = jest.fn();
const mockRefresh = jest.fn();

jest.mock('@clerk/nextjs', () => ({
  useUser: () => ({
    isLoaded: true,
    user: {
      firstName: 'Eliane',
      lastName: 'Mota',
      imageUrl: '',
      emailAddresses: [{ emailAddress: 'eliane@example.com' }],
    },
  }),
  useClerk: () => ({ signOut: () => mockSignOut() }),
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

import Footer from '@/components/layout/footer';
import { DashboardThemeProvider } from '@/components/theme/DashboardThemeProvider';

beforeEach(() => {
  jest.clearAllMocks();
  mockSignOut.mockResolvedValue(undefined);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
});

const openLogoutConfirm = () => {
  render(
    <DashboardThemeProvider>
      <Footer />
    </DashboardThemeProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: /Eliane Mota/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
};

describe('logout confirmation', () => {
  it('should ask before signing out', () => {
    openLogoutConfirm();

    expect(
      screen.getByRole('alertdialog', { name: 'Sair do Almanaque da Fala?' })
    ).toBeTruthy();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('should start focus on Cancelar', async () => {
    openLogoutConfirm();

    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe('Cancelar')
    );
  });

  it('should close without signing out on Cancelar', async () => {
    openLogoutConfirm();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('should close without signing out on Escape', async () => {
    openLogoutConfirm();

    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('should sign out and go to the sign-in page on confirm', async () => {
    let finishSignOut: () => void = () => {};
    mockSignOut.mockImplementation(
      () => new Promise<void>((resolve) => (finishSignOut = resolve))
    );
    openLogoutConfirm();

    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(
      Array.from(dialog.querySelectorAll('button')).find(
        (b) => b.textContent === 'Sair'
      )!
    );

    // Stays open, busy, until Clerk finishes.
    expect(screen.getByRole('button', { name: 'Saindo…' })).toBeTruthy();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();

    await act(async () => finishSignOut());

    expect(mockPush).toHaveBeenCalledWith('/sign-in');
    expect(mockRefresh).toHaveBeenCalled();
  });
});
