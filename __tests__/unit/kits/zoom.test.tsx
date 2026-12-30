/**
 * @jest-environment jsdom
 */
// "Ampliar" in the editor, and how the public page shows each sheet.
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

// The public page only shows the sheets; reviewing them large is for the editor.
it('should show sheets sharp with full access, with nothing to enlarge', () => {
  render(<KitPublicView kit={kit} full />);
  expect(screen.getByRole('img', { name: 'Trilha' }).getAttribute('src')).toBe(
    '/api/activities/p1/preview?w=480'
  );
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByText('Ampliar')).toBeNull();
});

it('should keep a paid sheet blurred for everyone else', () => {
  render(<KitPublicView kit={kit} full={false} />);
  expect(
    screen.getByRole('img', { name: /desfocada/ }).getAttribute('src')
  ).toBe('/api/public-preview/p1');
});

it('should tell visitors how often the kit was downloaded, once it has been', () => {
  const page = (downloads: number) =>
    render(<KitPublicView kit={{ ...kit, downloads }} full={false} />);
  page(0).unmount();
  expect(screen.queryByText(/download/)).toBeNull();
  page(1).unmount();
  page(12);
  expect(screen.getByText(/12 downloads/)).toBeTruthy();
});
