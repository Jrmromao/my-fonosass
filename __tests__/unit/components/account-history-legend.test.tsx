/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react';
import {
  AccountHistory,
  HISTORY_REFRESH_MS,
} from '@/components/account/AccountHistory';

const show = (scope?: 'account' | 'clinic') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AccountHistory url="/x" scope={scope} />
    </QueryClientProvider>
  );

describe('AccountHistory legend', () => {
  it('should say what the account history records and what it does not', () => {
    show();
    expect(screen.getByText('O que fica registrado aqui')).toBeInTheDocument();
    expect(
      screen.getByText(/Logins e downloads não são registrados/)
    ).toBeInTheDocument();
  });

  it('should tell the clinic that payments of professionals are not shown', () => {
    show('clinic');
    expect(
      screen.getByText(/assinatura de cada profissional não aparecem/)
    ).toBeInTheDocument();
  });
});

describe('AccountHistory refresh', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  const page = (label: string) => ({
    ok: true,
    json: async () => ({
      success: true,
      data: [
        { id: label, createdAt: '2027-01-01T12:00:00Z', label, email: null },
      ],
    }),
  });
  const tick = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  it('should show news by itself and keep the list when a refresh fails', async () => {
    jest.useFakeTimers();
    const fetchMock = jest
      .fn<() => Promise<unknown>>()
      .mockResolvedValueOnce(page('Primeiro'))
      .mockResolvedValueOnce(page('Novidade'))
      .mockRejectedValue(new Error('offline'));
    global.fetch = fetchMock as unknown as typeof fetch;

    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <AccountHistory url="/x" />
      </QueryClientProvider>
    );
    await tick(0);
    expect(screen.getByText('Primeiro')).toBeInTheDocument();

    await tick(HISTORY_REFRESH_MS + 50);
    expect(screen.getByText('Novidade')).toBeInTheDocument();

    await tick(HISTORY_REFRESH_MS + 50);
    expect(screen.getByText('Novidade')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
