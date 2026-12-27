/**
 * @jest-environment jsdom
 */
// docs/specs/perfil-clinica-ux, R1-R3.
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
  whatsapp: '5549999999999',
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
  const open = async () => {
    saved = view;
    render(<PublicProfileForm />);
    return (await screen.findByLabelText(
      'Nome de exibição'
    )) as HTMLInputElement;
  };

  it('should say what is missing and offer the preview', async () => {
    await open();
    expect(screen.getByText('Ainda não publicado')).toBeTruthy();
    expect(
      screen.getByText('Foto de rosto (recomendado)').textContent
    ).toContain('falta');
    expect(
      screen
        .getByRole('link', { name: 'Ver como os pais veem' })
        .getAttribute('href')
    ).toBe('/previa/perfil');
  });

  it('should not publish while there are unsaved changes', async () => {
    const name = await open();
    fireEvent.click(screen.getByLabelText(/^Concordo/));
    const publish = screen.getByRole('button', {
      name: 'Publicar perfil',
    }) as HTMLButtonElement;
    expect(publish.disabled).toBe(false);
    fireEvent.change(name, { target: { value: 'Outra Ana' } });
    expect(publish.disabled).toBe(true);
    press('Descartar');
    expect(name.value).toBe('Ana Teste');
    expect(publish.disabled).toBe(false);
  });
});
