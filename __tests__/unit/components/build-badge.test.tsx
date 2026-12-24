import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import React from 'react';

import { BuildBadge } from '@/components/dashboard/BuildBadge';

const fetchMock = jest.fn<(...args: unknown[]) => Promise<unknown>>();

const renderBadge = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <BuildBadge />
    </QueryClientProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  (global as unknown as { fetch: unknown }).fetch = fetchMock;
});

describe('BuildBadge', () => {
  it('shows version and commit', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          releases: [],
          build: { version: '0.1', commit: '2e133c2', ahead: 0 },
        },
      }),
    });
    renderBadge();
    expect(await screen.findByText('v0.1 · 2e133c2')).toBeTruthy();
  });

  it('shows only the commit when there is no version', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          releases: [],
          build: { version: null, commit: 'abc1234', ahead: null },
        },
      }),
    });
    renderBadge();
    expect(await screen.findByText('abc1234')).toBeTruthy();
  });

  it('renders nothing when the request fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    const { container } = renderBadge();
    await new Promise((r) => setTimeout(r, 50));
    expect(container.textContent).toBe('');
  });

  it('adds +N when the running code is N commits after the release tag', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          releases: [],
          build: { version: '0.1', commit: 'e8f5aef', ahead: 5 },
        },
      }),
    });
    renderBadge();
    expect(await screen.findByText('v0.1+5 · e8f5aef')).toBeTruthy();
  });

  it('shows no +N when it is unknown', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          releases: [],
          build: { version: '0.1', commit: 'e8f5aef', ahead: null },
        },
      }),
    });
    renderBadge();
    expect(await screen.findByText('v0.1 · e8f5aef')).toBeTruthy();
  });
});
