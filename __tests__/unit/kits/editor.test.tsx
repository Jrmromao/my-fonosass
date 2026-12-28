/**
 * @jest-environment jsdom
 */
// docs/specs/kits-compartilhaveis, R1: order, save, publish.
import { type EditableKit, KitEditor } from '@/components/kits/KitEditor';
import { move, SortableActivities } from '@/components/kits/SortableActivities';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('@/hooks/useCSRF', () => ({ useCSRF: () => ({ csrfToken: 't' }) }));
jest.mock('@/lib/ui/notify', () => ({
  notify: { success: jest.fn(), error: jest.fn() },
}));
jest.mock('@/components/kits/ActivityPicker', () => ({
  ActivityPicker: () => null,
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

it('should warn when no activity is free', () => {
  render(<KitEditor initial={kit} onClose={() => {}} />);
  expect(screen.getByText(/Nenhuma destas é grátis/)).toBeTruthy();
});

it('should publish with the activities in order', async () => {
  render(<KitEditor initial={kit} onClose={() => {}} />);
  press('Publicar');
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(writes()[0][0]).toBe('/api/admin/kits/kit1');
  expect(JSON.parse(writes()[0][1].body)).toMatchObject({
    activityIds: ['a', 'b'],
    published: true,
  });
  await screen.findByText('No ar');
});

it('should keep a new title only after Salvar', async () => {
  render(<KitEditor initial={kit} onClose={() => {}} />);
  const save = screen.getByRole('button', {
    name: 'Salvar',
  }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByText('Título').closest('button')!);
  fireEvent.change(screen.getByRole('textbox', { name: 'Título' }), {
    target: { value: 'Outro nome' },
  });
  press('Concluir');
  expect(writes()).toHaveLength(0);
  fireEvent.click(save);
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(JSON.parse(writes()[0][1].body)).toMatchObject({
    title: 'Outro nome',
    published: false,
  });
});

// As on the profile and clinic editors: the preview can be opened large.
it('should enlarge the preview at the chosen size', () => {
  render(<KitEditor initial={kit} onClose={() => {}} />);
  press('Computador');
  press('Ampliar');
  expect(screen.getByRole('dialog').textContent).toContain(
    'Como as colegas veem'
  );
  expect(
    screen.getAllByTitle('Prévia do kit no computador').length
  ).toBeGreaterThan(1);
});
