/**
 * Action feedback (DESIGN_SYSTEM.md, "Feedback de ações"): toasts through
 * notify, the legacy use-toast forwarding to them, busy buttons, the confirm
 * dialog that replaces window.confirm, and the panels using them.
 *
 * Toasts are NOT mocked: the real toaster renders them and the tests read the
 * screen. A mock of use-toast once hid that no toaster was mounted at all.
 * Only fetch (and the CSRF token) are faked.
 */
jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 'csrf-1' }),
}));

import { ClinicTeam } from '@/components/clinics/ClinicTeam';
import { AppToaster } from '@/components/ui/app-toaster';
import { BusyLabel } from '@/components/ui/busy-label';
import { useConfirm } from '@/components/ui/use-confirm';
import { toast as legacyToast } from '@/hooks/use-toast';
import { notify } from '@/lib/ui/notify';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import { toast as sonner } from 'sonner';

beforeEach(() => {
  jest.clearAllMocks();
});
// The toast store is global: empty it between tests.
afterEach(() => {
  act(() => {
    sonner.dismiss();
  });
});

describe('notify and the app toaster', () => {
  it('should put success and error messages on the screen', async () => {
    render(<AppToaster />);
    act(() => {
      notify.success('Dados salvos.', 'Falta enviar para aprovação.');
      notify.error('Não foi possível salvar.');
    });
    expect(await screen.findByText('Dados salvos.')).toBeTruthy();
    expect(screen.getByText('Falta enviar para aprovação.')).toBeTruthy();
    expect(screen.getByText('Não foi possível salvar.')).toBeTruthy();
  });

  it('should show the legacy use-toast calls too (they never showed before)', async () => {
    render(<AppToaster />);
    act(() => {
      legacyToast({ title: 'Nome atualizado' });
      legacyToast({
        title: 'Erro',
        description: 'Tente de novo.',
        variant: 'destructive',
      });
    });
    expect(await screen.findByText('Nome atualizado')).toBeTruthy();
    expect(screen.getByText('Tente de novo.')).toBeTruthy();
    expect(
      screen.getByText('Erro').closest('[data-type]')!.getAttribute('data-type')
    ).toBe('error');
  });

  it('should be mounted once in the root layout (regression: no toaster)', () => {
    const layout = fs.readFileSync(
      path.join(process.cwd(), 'app/layout.tsx'),
      'utf8'
    );
    expect(layout.match(/<AppToaster \/>/g)).toHaveLength(1);
  });
});

describe('BusyLabel', () => {
  it('should show a spinner and the gerund only while busy', () => {
    const { rerender, container } = render(
      <button type="button">
        <BusyLabel busy={false} busyText="Salvando…">
          Salvar
        </BusyLabel>
      </button>
    );
    expect(screen.getByRole('button').textContent).toBe('Salvar');
    rerender(
      <button type="button">
        <BusyLabel busy busyText="Salvando…">
          Salvar
        </BusyLabel>
      </button>
    );
    expect(screen.getByRole('button').textContent).toBe('Salvando…');
    expect(container.querySelector('svg.animate-spin')).toBeTruthy();
  });
});

function ConfirmHarness() {
  const [confirm, dialog] = useConfirm();
  const [result, setResult] = useState('');
  return (
    <>
      <button
        type="button"
        onClick={async () =>
          setResult(
            String(
              await confirm({
                title: 'Remover esta foto?',
                description: 'Ela não pode ser recuperada.',
                confirmText: 'Remover foto',
                destructive: true,
              })
            )
          )
        }
      >
        Abrir
      </button>
      <output>{result}</output>
      {dialog}
    </>
  );
}

describe('useConfirm', () => {
  it('should ask with the verb on the button and start on Cancelar', async () => {
    render(<ConfirmHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('Remover esta foto?');
    expect(dialog.textContent).toContain('Ela não pode ser recuperada.');
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    await waitFor(() => expect(document.activeElement).toBe(cancel));
    fireEvent.click(screen.getByRole('button', { name: 'Remover foto' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('true')
    );
  });

  it('should resolve false on Cancelar', async () => {
    render(<ConfirmHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('false')
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('ClinicTeam feedback', () => {
  const team = {
    seatLimit: 5,
    seatsUsed: 1,
    members: [
      {
        id: 'm1',
        status: 'ACTIVE' as const,
        billing: 'CLINIC' as const,
        pendingBilling: null,
        displayName: 'Ana Souza',
        email: null,
        acceptedAt: '2026-12-25T10:00:00.000Z',
        expiresAt: null,
        accessUntil: null,
        acceptedResult: null,
      },
    ],
  };

  it('should ask in a dialog before removing, then toast the result (no window.confirm)', async () => {
    const confirmSpy = jest.spyOn(window, 'confirm');
    const fetchMock = jest.fn(async () => ({
      json: async () => ({ success: true }),
    }));
    global.fetch = fetchMock as unknown as typeof fetch;
    const onChange = jest.fn(async () => undefined);
    render(
      <>
        <ClinicTeam
          team={team as unknown as Parameters<typeof ClinicTeam>[0]['team']}
          onChange={onChange}
        />
        <AppToaster />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('Remover da equipe?');
    expect(fetchMock).not.toHaveBeenCalled(); // nothing before confirming

    fireEvent.click(screen.getAllByRole('button', { name: 'Remover' }).at(-1)!);
    expect(await screen.findByText('Removida da equipe.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/painel/clinica/equipe/m1',
      expect.objectContaining({ method: 'DELETE' })
    );
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('should toast the API error and keep the field error next to the field', async () => {
    global.fetch = jest.fn(async () => ({
      json: async () => ({
        success: false,
        error: 'Revise os campos destacados.',
        fields: { email: ['Informe um e-mail válido.'] },
      }),
    })) as unknown as typeof fetch;
    render(
      <>
        <ClinicTeam
          team={team as unknown as Parameters<typeof ClinicTeam>[0]['team']}
          onChange={jest.fn(async () => undefined)}
        />
        <AppToaster />
      </>
    );
    fireEvent.change(screen.getByLabelText('E-mail da profissional'), {
      target: { value: 'nao-e-email' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(
      await screen.findByText('Revise os campos destacados.')
    ).toBeTruthy();
    expect(screen.getByText('Informe um e-mail válido.')).toBeTruthy();
    expect(document.activeElement?.id).toBe('invite-email');
  });
});
