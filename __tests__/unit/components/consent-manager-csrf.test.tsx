/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@clerk/nextjs', () => {
  const user = { id: 'user_1' };
  return { useUser: () => ({ user }) };
});
jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 'token-123' }),
}));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));

import EnhancedConsentManager from '@/components/legal/EnhancedConsentManager';

// Regression: /api/consent/record requires a CSRF token, so the panel must send it.
describe('EnhancedConsentManager', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('should send the CSRF token when saving preferences', async () => {
    const fetchMock = jest.fn<(url: string, init?: any) => Promise<any>>(
      async () => ({ json: async () => ({ success: true, data: [] }) })
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    render(<EnhancedConsentManager isOpen />);
    const toggle = screen
      .getAllByRole('switch')
      .find((element) => !(element as HTMLButtonElement).disabled)!;
    fireEvent.click(toggle);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/consent/record',
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-CSRF-Token': 'token-123' }),
        })
      )
    );
  });
});
