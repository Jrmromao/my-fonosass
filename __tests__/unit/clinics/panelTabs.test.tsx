/**
 * @jest-environment jsdom
 */
// docs/specs/perfil-clinica-ux, R3-R5.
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

let refused: Record<string, string[]> | null = null;

beforeEach(() => {
  refused = null;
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
      data: { clinic, team, role: 'responsible' },
    });
  }) as unknown as typeof fetch;
});

const open = async () => {
  render(<ClinicPanel />);
  return (await screen.findByLabelText('Nome da clínica')) as HTMLInputElement;
};
const tab = (name: string) => screen.getByRole('tab', { name });
const selected = (name: string) =>
  tab(name).getAttribute('aria-selected') === 'true';

it('should split the clinic into four tabs', async () => {
  await open();
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
    'Dados',
    'Página',
    'Equipe',
    'Publicação',
  ]);
  expect(selected('Dados')).toBe(true);
});

it('should offer to save only after a change, and discard it', async () => {
  const name = await open();
  expect(screen.queryByText('Você tem alterações não salvas.')).toBeNull();
  fireEvent.change(name, { target: { value: 'Outro nome' } });
  expect(screen.getByText('Você tem alterações não salvas.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
  expect(name.value).toBe('Clínica Teste');
});

it('should keep unsaved edits when a logo is uploaded', async () => {
  const name = await open();
  fireEvent.change(name, { target: { value: 'Outro nome' } });
  const input = screen
    .getByText('Enviar logo')
    .closest('label')!
    .querySelector('input')!;
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'logo.png', { type: 'image/png' })] },
  });
  await waitFor(() =>
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/painel/clinica/logo',
      expect.anything()
    )
  );
  await new Promise((r) => setTimeout(r, 50));
  expect(name.value).toBe('Outro nome');
});

it('should open the tab of a refused field', async () => {
  const name = await open();
  refused = { bio: ['A apresentação é longa demais.'] };
  fireEvent.change(name, { target: { value: 'Outro nome' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
  await waitFor(() => expect(selected('Página')).toBe(true));
});
