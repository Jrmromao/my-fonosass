/**
 * @jest-environment jsdom
 */
// The admin's preview must show what a colleague sees, not the admin's view.
import { KitActions } from '@/components/kits/KitActions';
import { PreviewDialog } from '@/components/public-profile/PreviewFrame';
import { render, screen } from '@testing-library/react';

jest.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isSignedIn: true, isLoaded: true }),
}));
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

it('should show the visitor button in the preview, even signed in', () => {
  render(
    <KitActions
      slug="kit"
      title="Kit"
      url="https://x.test/kit/kit"
      free={[{ id: 'a', name: 'Sapo' }]}
      all={null}
      preview
    />
  );
  expect(
    screen.getByRole('link', {
      name: 'Criar conta grátis e baixar 1 atividade',
    })
  ).toBeTruthy();
});

it('should let the preview dialog name its audience', () => {
  render(
    <PreviewDialog
      open
      onOpenChange={() => {}}
      initial="mobile"
      version="1"
      src="/previa/kit/1"
      name="do kit"
      title="Como as colegas veem"
    />
  );
  expect(screen.getByText('Como as colegas veem')).toBeTruthy();
});
