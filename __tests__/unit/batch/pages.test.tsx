/**
 * @jest-environment jsdom
 */
// While the role is being checked, say so instead of a blank screen.
import BatchUploadPage from '@/app/painel/administracao/lote/page';
import { render, screen } from '@testing-library/react';

jest.mock('@/hooks/useUserRole', () => ({
  useUserRole: () => ({ role: 'GUEST', isLoading: true }),
}));
jest.mock('@/components/batch/BatchUpload', () => ({
  BatchUpload: () => null,
}));

it('should show that the upload page is loading', () => {
  render(<BatchUploadPage />);
  expect(screen.getByText('Carregando…')).toBeTruthy();
});
