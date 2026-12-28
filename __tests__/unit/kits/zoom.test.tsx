/**
 * @jest-environment jsdom
 */
// "Ampliar": review each sheet of a kit at full size.
import { KitPublicView } from '@/components/kits/KitPublicView';
import { SortableActivities } from '@/components/kits/SortableActivities';
import type { KitView } from '@/lib/kits/service';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('@/components/layout/SharedNavbar', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/layout/LandingFooter', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/kits/KitActions', () => ({ KitActions: () => null }));

it('should open a sheet large from the editor, free or paid', () => {
  render(
    <SortableActivities
      items={[{ id: 'p1', title: 'Trilha', subject: 's', free: false }]}
      onChange={() => {}}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Ampliar Trilha' }));
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Trilha' }).getAttribute('src')).toBe(
    '/api/activities/p1/preview?w=960'
  );
});

const kit: KitView = {
  slug: 'kit',
  title: 'Kit',
  tip: 'Como uso este kit.',
  ageRange: null,
  phoneme: null,
  author: { name: 'Eliane Mota', crfa: null, photo: null },
  activities: [
    {
      id: 'p1',
      title: 'Trilha',
      description: 'Trilha.',
      free: false,
      image: '/api/public-preview/p1',
    },
  ],
  freeImageFileIds: [],
};

it('should let someone with full access enlarge a paid sheet', () => {
  render(<KitPublicView kit={kit} full />);
  expect(
    screen.getByRole('link', { name: 'Trilha, ampliar' }).getAttribute('href')
  ).toBe('/api/activities/p1/preview?w=960');
});

it('should keep a paid sheet blurred for everyone else', () => {
  render(<KitPublicView kit={kit} full={false} />);
  expect(screen.queryByRole('link', { name: 'Trilha, ampliar' })).toBeNull();
  expect(
    screen.getByRole('img', { name: /desfocada/ }).getAttribute('src')
  ).toBe('/api/public-preview/p1');
});
