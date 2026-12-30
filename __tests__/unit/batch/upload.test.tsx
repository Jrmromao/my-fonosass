/**
 * @jest-environment jsdom
 */
// docs/specs/envio-em-lote, R1, R6, R7 and R8.
import { BatchUpload } from '@/components/batch/BatchUpload';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockCreate = jest.fn();
const mockPage = jest.fn();
const mockSubmit = jest.fn();
jest.mock('@/lib/actions/activity.action', () => ({
  createBatchActivity: (form: FormData) => mockCreate(form),
  addActivityPage: (form: FormData) => mockPage(form),
  submitActivityForReview: (id: string) => mockSubmit(id),
}));
jest.mock('@/hooks/useCSRF', () => ({ useCSRF: () => ({ csrfToken: 't' }) }));

const file = (name: string, content = name) =>
  new File([content], name, { type: 'application/pdf' });
const pick = async (...files: File[]) => {
  const input = document.querySelector('input[type="file"]')!;
  fireEvent.change(input, { target: { files } });
  await screen.findByRole('button', { name: /^Enviar \d/ });
};
const tick = (name: string) =>
  fireEvent.click(screen.getByRole('checkbox', { name: `Selecionar ${name}` }));
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  let n = 0;
  mockCreate.mockImplementation(async () => ({
    success: true,
    activity: { id: `act${n++}` },
  }));
  mockPage.mockResolvedValue({ success: true });
  mockSubmit.mockResolvedValue({ success: true });
  global.fetch = jest.fn().mockResolvedValue({}) as unknown as typeof fetch;
});

it('should send identical files only once', async () => {
  render(<BatchUpload />);
  await pick(file('a.pdf', 'same'), file('copy.pdf', 'same'));
  expect(screen.getByRole('alert').textContent).toContain(
    'Arquivos repetidos ignorados: 1.'
  );
  expect(
    screen.getByRole('button', { name: 'Enviar 1 atividade' })
  ).toBeTruthy();
});

it('should join files into one activity, in page order', async () => {
  render(<BatchUpload />);
  await pick(file('frente.pdf'), file('verso.pdf'));
  tick('frente.pdf');
  tick('verso.pdf');
  press('Juntar em uma atividade');
  // Move the second page first.
  fireEvent.keyDown(screen.getByLabelText(/^Página 2: verso.pdf/), {
    key: 'ArrowLeft',
  });
  press('Enviar 1 atividade');
  await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith('act0'));
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(mockPage.mock.calls.map(([f]) => f.get('file').name)).toEqual([
    'verso.pdf',
    'frente.pdf',
  ]);
});

it('should remove a failed activity, go on, and allow another try', async () => {
  mockPage.mockResolvedValueOnce({
    success: false,
    error: 'Arquivo inválido.',
  });
  render(<BatchUpload />);
  await pick(file('a.pdf'), file('b.pdf'));
  press('Enviar 2 atividades');
  await screen.findByText('Arquivo inválido.');
  await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith('act1'));
  expect(global.fetch).toHaveBeenCalledWith('/api/admin/activities/act0', {
    method: 'DELETE',
    headers: { 'X-CSRF-Token': 't' },
  });
  press('Enviar 1 atividade');
  await screen.findByRole('link', { name: 'Ir para a Revisão' });
});

// 220 files: a second try after an interruption must not duplicate.
it('should skip a file already uploaded, unless asked', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    json: async () => ({ success: true, data: ['a.pdf'] }),
  }) as unknown as typeof fetch;
  render(<BatchUpload />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 0));
  await pick(file('a.pdf'), file('b.pdf'));
  expect(screen.getByText(/Já enviada antes/)).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Enviar 1 atividade' })
  ).toBeTruthy();
  press('Enviar de novo');
  expect(
    screen.getByRole('button', { name: 'Enviar 2 atividades' })
  ).toBeTruthy();
});
