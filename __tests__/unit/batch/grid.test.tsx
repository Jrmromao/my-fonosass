/**
 * @jest-environment jsdom
 */
// Step 1: bring the joined activities to the top (docs/specs/envio-em-lote).
import { MergeGrid } from '@/components/batch/MergeGrid';
import { fireEvent, render, screen } from '@testing-library/react';

const item = (name: string, pageCount: number) => ({
  id: name,
  name,
  pageCount,
  phoneme: '',
  type: 'OTHER',
  status: 'PENDING_REVIEW',
  createdAt: '2026-12-30T12:00:00.000Z',
  description: '',
});

const names = () =>
  Array.from(document.querySelectorAll('li > button[aria-pressed]')).map((b) =>
    b.getAttribute('aria-label')
  );

it('should show joined activities first, most pages first, when asked', () => {
  render(
    <MergeGrid
      queue={[item('um', 1), item('dois', 2), item('tres', 1), item('sete', 7)]}
      onMerge={async () => true}
      onSplit={async () => true}
    />
  );
  expect(names()).toEqual(['um', 'dois, 2 páginas', 'tres', 'sete, 7 páginas']);
  const toggle = screen.getByRole('button', { name: 'Juntadas primeiro (2)' });
  fireEvent.click(toggle);
  expect(names()).toEqual(['sete, 7 páginas', 'dois, 2 páginas', 'um', 'tres']);
  fireEvent.click(toggle);
  expect(names()[0]).toBe('um');
});
