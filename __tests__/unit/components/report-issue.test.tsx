/**
 * "Reportar problema": one dialog, opened from the menu or from an error
 * message (which fills in what the screen said). Real toaster and dialog.
 */
jest.mock('next/navigation', () => ({ usePathname: () => '/painel/clinica' }));
jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 'csrf-1' }),
}));

import {
  ReportIssueButton,
  ReportIssueDialog,
} from '@/components/layout/ReportIssueButton';
import { AppToaster } from '@/components/ui/app-toaster';
import { notify } from '@/lib/ui/notify';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { toast as sonner } from 'sonner';

afterEach(() => {
  act(() => {
    sonner.dismiss();
  });
});

const description = () =>
  screen.getByLabelText('Descrição') as HTMLTextAreaElement;

describe('Reportar problema', () => {
  it('should open an empty form from the menu button', async () => {
    render(
      <>
        <ReportIssueButton />
        <ReportIssueDialog />
      </>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reportar problema' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(description().value).toBe('');
  });

  it('should offer it on an error toast and send what the screen said', async () => {
    const fetchMock = jest.fn(async () => ({ ok: true }));
    global.fetch = fetchMock as unknown as typeof fetch;
    render(
      <>
        <AppToaster />
        <ReportIssueDialog />
      </>
    );
    act(() => {
      notify.error('Não foi possível salvar a foto.');
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Reportar problema' })
    );
    await screen.findByRole('dialog');
    expect(description().value).toBe(
      'Erro exibido: Não foi possível salvar a foto.\n'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      { body: string },
    ];
    expect(url).toBe('/api/user/report-issue');
    expect(JSON.parse(init.body)).toMatchObject({
      category: 'PROBLEMA',
      pagePath: '/painel/clinica',
    });
    expect(JSON.parse(init.body).message).toContain('salvar a foto');
  });

  it('should not offer it for form errors, or where there is no dialog', async () => {
    const { rerender } = render(
      <>
        <AppToaster />
        <ReportIssueDialog />
      </>
    );
    act(() => {
      notify.error('Revise os campos destacados.', undefined, {
        report: false,
      });
    });
    await screen.findByText('Revise os campos destacados.');
    expect(
      screen.queryByRole('button', { name: 'Reportar problema' })
    ).toBeNull();

    rerender(<AppToaster />);
    act(() => {
      notify.error('Erro em uma página pública.');
    });
    await screen.findByText('Erro em uma página pública.');
    expect(
      screen.queryByRole('button', { name: 'Reportar problema' })
    ).toBeNull();
  });
});
