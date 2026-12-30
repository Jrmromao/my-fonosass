/**
 * @jest-environment jsdom
 */
// docs/specs/kits-compartilhaveis, R1: order, autosave, publish, new kit.
import { KitEditor } from '@/components/kits/KitEditor';
import { type EditableKit, NEW_KIT } from '@/components/kits/kitShared';
import { move, SortableActivities } from '@/components/kits/SortableActivities';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/hooks/useCSRF', () => ({ useCSRF: () => ({ csrfToken: 't' }) }));
jest.mock('@/lib/ui/notify', () => ({
  notify: { success: jest.fn(), error: jest.fn() },
}));
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('next/navigation', () => ({ useRouter: () => mockRouter }));
// Stands in for the picker: one button that adds two activities.
jest.mock('@/components/kits/ActivityPicker', () => ({
  ActivityPicker: ({
    open,
    onAdd,
  }: {
    open: boolean;
    onAdd: (list: unknown[]) => void;
  }) =>
    open ? (
      <button
        type="button"
        onClick={() =>
          onAdd([
            { id: 'a', title: 'Sapo', subject: 's', free: true },
            { id: 'b', title: 'Bolo', subject: 's', free: false },
          ])
        }
      >
        escolher duas
      </button>
    ) : null,
}));

const activity = (id: string, title: string, free = false) => ({
  id,
  title,
  subject: 'Fonema /s/',
  free,
});
const kit: EditableKit = {
  id: 'kit1',
  title: 'Kit de teste',
  tip: 'Uso nas primeiras sessões.',
  ageRange: null,
  published: false,
  activities: [activity('a', 'Sapo'), activity('b', 'Bolo')],
};

beforeEach(() => {
  window.history.replaceState = jest.fn((_s, _t, url) => {
    window.location.pathname = String(url);
  });
  global.fetch = jest.fn(() =>
    Promise.resolve({
      json: async () => ({ success: true, data: { id: 'kit1' } }),
    })
  ) as unknown as typeof fetch;
});

const writes = () =>
  (global.fetch as jest.Mock).mock.calls.filter(([, init]) => init?.method);
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

it('should move an item without losing any', () => {
  expect(move(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
});

it('should reorder by dragging the handle', () => {
  const onChange = jest.fn();
  const { container } = render(
    <SortableActivities items={kit.activities} onChange={onChange} />
  );
  const rows = container.querySelectorAll('li');
  rows.forEach((row, i) => {
    row.getBoundingClientRect = () =>
      ({ top: i * 100, bottom: i * 100 + 99 }) as DOMRect;
  });
  fireEvent.pointerDown(rows[1].querySelector('[aria-hidden]')!);
  fireEvent(window, new MouseEvent('pointermove', { clientY: 10 }));
  fireEvent(window, new MouseEvent('pointerup'));
  expect(onChange.mock.calls[0][0].map((a: { id: string }) => a.id)).toEqual([
    'b',
    'a',
  ]);
});

const sent = (i = 0) => JSON.parse(writes()[i][1].body);
const open = () => render(<KitEditor initial={kit} />);
const editTitle = (value: string) => {
  fireEvent.click(screen.getByText('Título').closest('button')!);
  fireEvent.change(screen.getByRole('textbox', { name: 'Título' }), {
    target: { value },
  });
  press('Salvar');
};

it('should warn when no activity is free', () => {
  open();
  expect(screen.getByText(/Nenhuma destas é grátis/)).toBeTruthy();
});

it('should save a change on its own, keeping it a draft', async () => {
  open();
  expect(
    screen.getByRole('status', { name: 'Situação do salvamento' }).textContent
  ).toBe('Salvo');
  editTitle('Outro nome');
  await waitFor(() => expect(writes()).toHaveLength(1), { timeout: 2000 });
  expect(writes()[0][0]).toBe('/api/admin/kits/kit1');
  expect(sent()).toMatchObject({ title: 'Outro nome', published: false });
  await waitFor(() =>
    expect(
      screen.getByRole('status', { name: 'Situação do salvamento' }).textContent
    ).toBe('Salvo')
  );
});

it('should not let a live kit drop below the minimums', async () => {
  render(<KitEditor initial={{ ...kit, published: true }} />);
  editTitle('a');
  expect(screen.getByRole('alert').textContent).toBe(
    'Informe o título do kit.'
  );
  await new Promise((r) => setTimeout(r, 800));
  expect(writes()).toHaveLength(0);
});

it('should not retry a refused save until something changes', async () => {
  (global.fetch as jest.Mock).mockImplementation(async () => ({
    json: async () => ({ success: false, error: 'Falhou.' }),
  }));
  open();
  editTitle('Outro nome');
  await waitFor(
    () =>
      expect(
        screen.getByRole('status', { name: 'Situação do salvamento' })
          .textContent
      ).toBe('Não salvo'),
    { timeout: 2000 }
  );
  await new Promise((r) => setTimeout(r, 800));
  expect(writes()).toHaveLength(1);
});

it('should publish and then offer the link', async () => {
  open();
  press('Publicar');
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(sent()).toMatchObject({ activityIds: ['a', 'b'], published: true });
  await screen.findByRole('button', { name: 'Copiar link' });
  expect(screen.queryByRole('button', { name: 'Publicar' })).toBeNull();
});

it('should save what is pending before going back', async () => {
  open();
  editTitle('Outro nome');
  press('Voltar para a lista de kits');
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalled());
  expect(sent()).toMatchObject({ title: 'Outro nome' });
});

// As on the profile and clinic editors: the preview can be opened large.
it('should enlarge the preview at the chosen size', () => {
  open();
  press('Computador');
  press('Ampliar');
  expect(screen.getByRole('dialog').textContent).toContain(
    'Como as colegas veem'
  );
  expect(
    screen.getAllByTitle('Prévia do kit no computador').length
  ).toBeGreaterThan(1);
});

describe('a new kit', () => {
  const start = () => render(<KitEditor initial={NEW_KIT} />);

  it('should open on the editor and write nothing until a change', async () => {
    start();
    expect(screen.getByRole('heading', { name: 'Novo kit' })).toBeTruthy();
    expect(screen.getByText(/A prévia aparece aqui/)).toBeTruthy();
    await new Promise((r) => setTimeout(r, 800));
    expect(writes()).toHaveLength(0);
  });

  it('should say what is missing to publish', () => {
    start();
    expect(screen.getByText(/Para publicar falta/).textContent).toBe(
      'Para publicar falta: o título, "Como eu uso", 2 atividades.'
    );
    expect(
      (screen.getByRole('button', { name: 'Publicar' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it('should create only one draft when leaving during the first save', async () => {
    let answer = () => {};
    (global.fetch as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = () =>
            resolve({
              json: async () => ({ success: true, data: { id: 'kit1' } }),
            });
        })
    );
    start();
    editTitle('Ki');
    await waitFor(() => expect(writes()).toHaveLength(1), { timeout: 2000 });
    press('Voltar para a lista de kits');
    answer();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalled());
    expect(writes().filter(([, init]) => init.method === 'POST')).toHaveLength(
      1
    );
  });

  it('should create an unfinished draft on the first change', async () => {
    start();
    editTitle('Ki');
    await waitFor(() => expect(writes()).toHaveLength(1), { timeout: 2000 });
    expect(writes()[0][0]).toBe('/api/admin/kits');
    expect(writes()[0][1].method).toBe('POST');
    expect(sent()).toMatchObject({ title: 'Ki', published: false });
    await waitFor(() =>
      expect(window.location.pathname).toBe('/painel/administracao/kits/kit1')
    );
    expect(screen.getByTitle('Prévia do kit no celular')).toBeTruthy();
  });
});

// The minimum is said up front, not only after a refused attempt.
it('should show the minimum and the count while typing', () => {
  open();
  fireEvent.click(screen.getByText('Como eu uso').closest('button')!);
  const field = screen.getByRole('textbox', { name: 'Como eu uso' });
  fireEvent.change(field, { target: { value: 'Curto' } });
  const note = document.getElementById(
    field.getAttribute('aria-describedby')!
  )!;
  expect(note.textContent).toBe('5 de 600 caracteres. Mínimo: 10.');
});
