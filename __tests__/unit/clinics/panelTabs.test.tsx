/**
 * @jest-environment jsdom
 */
// docs/specs/perfil-clinica-ux, R5, R7-R9.
import { ClinicPanel } from '@/components/clinics/ClinicPanel';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/hooks/useCSRF', () => ({ useCSRF: () => ({ csrfToken: 't' }) }));
jest.mock('@/lib/ui/notify', () => ({
  notify: { success: jest.fn(), error: jest.fn() },
}));
jest.mock('@/components/clinics/ClinicTeam', () => ({
  ClinicTeam: () => <p>equipe da clínica</p>,
}));

const clinic = {
  id: 'clinic0000000001',
  handle: 'clinica.teste',
  name: 'Clínica Teste',
  cnpj: '12345678000195',
  showCnpj: false,
  cep: '89700000',
  street: 'Rua A',
  number: '1',
  complement: '',
  neighborhood: 'Centro',
  uf: 'SC',
  cityIbgeCode: 4204301,
  whatsapp: '49999999999',
  phone: '',
  hours: '',
  instagram: '',
  website: '',
  bio: 'Texto',
  theme: 'PADRAO',
  services: [],
  ageGroups: [],
  story: '',
  foundedYear: '',
  techLeadName: '',
  techLeadCrfa: '',
  techLeadAuthorized: false,
  amenities: [],
  photos: [],
  status: 'DRAFT',
  rejectionReason: null,
  needsReview: false,
  suspended: false,
  published: false,
  seatLimit: 3,
  visible: false,
  clinicUrl: 'https://exemplo/@clinica.teste',
  shortUrl: null,
  logoUrl: null,
  coverUrl: null,
};
const team = { seatLimit: 3, seatsUsed: 0, members: [] };

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ status, ok: status < 400, json: async () => body });

// jsdom has no layout.
Element.prototype.scrollIntoView = jest.fn();

let role: 'responsible' | 'admin' = 'responsible';
let current: typeof clinic | null = clinic;
let refused: Record<string, string[]> | null = null;

beforeEach(() => {
  refused = null;
  role = 'responsible';
  current = clinic;
  global.fetch = jest.fn((url: unknown, init?: { method?: string }) => {
    if (String(url).startsWith('/api/geo/')) {
      return reply({
        success: true,
        data: [{ code: 4204301, name: 'Concórdia' }],
      });
    }
    if (init?.method === 'PUT' && refused) {
      return reply({ success: false, error: 'Confira.', fields: refused }, 400);
    }
    return reply({
      success: true,
      data: current ? { clinic: current, team, role } : null,
    });
  }) as unknown as typeof fetch;
});

const open = async () => {
  render(<ClinicPanel />);
  await screen.findByText('Identidade');
};
const row = (label: string) =>
  screen.getByText(label, { selector: 'button > span' }).closest('button')!;
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const writes = () =>
  (global.fetch as jest.Mock).mock.calls.filter(
    ([, init]) => init?.method === 'PUT'
  );

it('should read as a list beside the real page', async () => {
  await open();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(row('Nome').textContent).toContain('Clínica Teste');
  expect(
    screen.getByTitle('Prévia da clínica no celular').getAttribute('src')
  ).toBe('/previa/clinica/clinic0000000001?moldura=1');
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
    'Página',
    'Equipe',
  ]);
});

it('should save one row, sending the whole clinic', async () => {
  await open();
  fireEvent.click(row('Horário'));
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Horário de atendimento' }),
    {
      target: { value: '8h às 18h' },
    }
  );
  press('Salvar');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(JSON.parse(writes()[0][1].body)).toMatchObject({
    hours: '8h às 18h',
    name: 'Clínica Teste',
    cityIbgeCode: 4204301,
  });
});

it('should keep the dialog open on a refused save', async () => {
  await open();
  refused = { bio: ['A apresentação é longa demais.'] };
  fireEvent.click(row('Apresentação'));
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Apresentação curta' }),
    {
      target: { value: 'Outra' },
    }
  );
  press('Salvar');
  await screen.findByText('A apresentação é longa demais.');
});

// PR #103: an administrator edits, but identity and publishing stay with the
// responsible.
it('should lock identity and hide publishing for an administrator', async () => {
  role = 'admin';
  await open();
  for (const label of ['Nome', 'CNPJ', 'Endereço', 'Resp. técnica']) {
    expect(screen.queryByText(label, { selector: 'button > span' })).toBeNull();
  }
  expect(row('WhatsApp')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'Enviar para aprovação' })
  ).toBeNull();
});

it('should ask for consent before sending for approval', async () => {
  await open();
  press('Enviar para aprovação');
  const confirm = screen.getByRole('button', {
    name: 'Confirmar',
  }) as HTMLButtonElement;
  expect(confirm.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(confirm.disabled).toBe(false);
});

it('should register a new clinic in three steps, saving once', async () => {
  current = null;
  render(<ClinicPanel />);
  await screen.findByText('Passo 1 de 3');
  const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  press('Continuar');
  expect(screen.getAllByText('Preencha.').length).toBeGreaterThan(0);
  type('Nome da clínica', 'Clínica Teste');
  type('Nome de usuário', 'clinica.teste');
  type('CNPJ', '12345678000195');
  press('Continuar');
  type('CEP', '89700000');
  type('Estado', 'SC');
  await screen.findByRole('option', { name: 'Concórdia' });
  type('Cidade', '4204301');
  type('Bairro', 'Centro');
  type('Rua', 'Rua A');
  type('Número', '1');
  press('Continuar');
  type('WhatsApp', '49999999999');
  expect(writes()).toHaveLength(0);
  press('Cadastrar clínica');
  await waitFor(() => expect(writes()).toHaveLength(1));
});

// Regression: an empty tag list rendered a blank value.
it('should offer to add an empty list', async () => {
  await open();
  for (const label of ['Atendimentos', 'Quem atende', 'Estrutura']) {
    expect(row(label).textContent).toContain('Adicionar');
  }
});
