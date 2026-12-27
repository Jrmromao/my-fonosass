/**
 * @jest-environment jsdom
 */
// docs/specs/perfil-clinica-ux, R1, R2, R7, R8.
import { PublicProfileForm } from '@/components/public-profile/PublicProfileForm';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/hooks/useCSRF', () => ({ useCSRF: () => ({ csrfToken: 't' }) }));
jest.mock('@/lib/ui/notify', () => ({
  notify: { success: jest.fn(), error: jest.fn() },
}));
Element.prototype.scrollIntoView = jest.fn();

const view = {
  username: 'ana.teste',
  displayName: 'Ana Teste',
  crfa: '3-11111',
  uf: 'SC',
  cityIbgeCode: 4204301,
  neighborhood: '',
  specialties: ['LINGUAGEM'],
  ageGroups: ['CRIANCAS'],
  modalities: ['PRESENCIAL'],
  bio: '',
  whatsapp: '49999999999',
  instagram: '',
  website: '',
  includeFamilyPage: true,
  slug: 'ana.teste',
  published: false,
  moderationBlocked: false,
  visible: false,
  profileUrl: 'https://exemplo/@ana.teste',
  shortUrl: null,
  photoUrl: null,
};

let saved: typeof view | null = null;

beforeEach(() => {
  saved = null;
  global.fetch = jest.fn((url: unknown) => {
    const path = String(url);
    const data = path.startsWith('/api/geo/')
      ? [{ code: 4204301, name: 'Concórdia' }]
      : path.includes('/usuario')
        ? { available: true }
        : saved;
    return Promise.resolve({
      status: 200,
      json: async () => ({ success: true, data }),
    });
  }) as unknown as typeof fetch;
});

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const step = () => screen.getByRole('heading', { level: 2 }).textContent;

describe('first-time setup', () => {
  it('should not advance while a required field is missing', async () => {
    render(<PublicProfileForm />);
    await screen.findByText('Passo 1 de 4');
    press('Continuar');
    expect(step()).toBe('Quem é você');
    expect(screen.getByText('Informe o nome de exibição.')).toBeTruthy();
    expect(screen.getByText('Informe o CRFa.')).toBeTruthy();
  });

  it('should save once, after the fourth step', async () => {
    render(<PublicProfileForm />);
    await screen.findByText('Passo 1 de 4');
    type('Nome de exibição', 'Ana Teste');
    type('Nome de usuário', 'ana.teste');
    type('CRFa', '3-11111');
    press('Continuar');

    type('Estado', 'SC');
    await screen.findByRole('option', { name: 'Concórdia' });
    type('Cidade', '4204301');
    fireEvent.click(screen.getByLabelText('Presencial'));
    press('Continuar');

    fireEvent.click(screen.getByLabelText('Linguagem'));
    fireEvent.click(screen.getByLabelText('Crianças'));
    press('Continuar');

    type('WhatsApp para contato', '(49) 99999-9999');
    const writes = () =>
      (global.fetch as jest.Mock).mock.calls.filter(
        ([, init]) => init?.method === 'PUT'
      );
    expect(writes()).toHaveLength(0);
    press('Criar perfil');
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0][1].body)).toMatchObject({
      username: 'ana.teste',
      cityIbgeCode: 4204301,
      specialties: ['LINGUAGEM'],
    });
  });
});

describe('editor', () => {
  const open = async (over: Partial<typeof view> = {}) => {
    saved = { ...view, ...over };
    render(<PublicProfileForm />);
    await screen.findByText('Rascunho');
  };
  const row = (label: string) =>
    screen.getByText(label, { selector: 'button > span' }).closest('button')!;
  const writes = () =>
    (global.fetch as jest.Mock).mock.calls.filter(
      ([, init]) => init?.method === 'PUT'
    );

  it('should read as a list, with no form on arrival', async () => {
    await open();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(row('Nome').textContent).toContain('Ana Teste');
    expect(row('WhatsApp').textContent).toContain('(49) 99999-9999');
    expect(screen.getByText('Adicione a sua foto')).toBeTruthy();
  });

  it('should show the real page in a phone or computer frame', async () => {
    await open();
    expect(
      screen.getByTitle('Prévia do perfil no celular').getAttribute('src')
    ).toBe('/previa/perfil?moldura=1');
    press('Computador');
    expect(screen.getByTitle('Prévia do perfil no computador')).toBeTruthy();
  });

  it('should edit one row and close after saving', async () => {
    await open();
    fireEvent.click(row('Sobre você'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    const save = screen.getByRole('button', {
      name: 'Salvar',
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(document.getElementById('bio')!, {
      target: { value: 'Atendo crianças.' },
    });
    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(JSON.parse(writes()[0][1].body)).toMatchObject({
      bio: 'Atendo crianças.',
      username: 'ana.teste',
    });
  });

  it('should drop the edit on cancel', async () => {
    await open();
    fireEvent.click(row('Nome'));
    type('Nome de exibição', 'Outra Ana');
    press('Cancelar');
    fireEvent.click(row('Nome'));
    expect(
      (screen.getByLabelText('Nome de exibição') as HTMLInputElement).value
    ).toBe('Ana Teste');
    expect(writes()).toHaveLength(0);
  });

  it('should ask for consent before publishing', async () => {
    await open();
    press('Publicar perfil');
    const publish = screen.getByRole('button', {
      name: 'Publicar',
    }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/^Concordo/));
    expect(publish.disabled).toBe(false);
  });
});
