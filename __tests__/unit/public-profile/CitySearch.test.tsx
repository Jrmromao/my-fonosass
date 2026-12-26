import { CitySearch } from '@/components/public-profile/CitySearch';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));

beforeEach(() => {
  mockPush.mockReset();
  global.fetch = jest.fn(async () => ({
    json: async () => ({
      success: true,
      data: [{ code: 5300108, name: 'Brasília' }],
    }),
  })) as unknown as typeof fetch;
});

describe('CitySearch', () => {
  it('should keep the button disabled until a state is chosen', () => {
    render(<CitySearch />);
    expect(screen.getByRole('button', { name: /Buscar/ })).toBeDisabled();
    expect(screen.getByLabelText('Cidade')).toBeDisabled();
  });

  it('should go to the city page with an accent-free slug', async () => {
    render(<CitySearch />);
    fireEvent.change(screen.getByLabelText('Estado'), {
      target: { value: 'DF' },
    });
    await waitFor(() =>
      expect(
        screen.getByRole('option', { name: 'Brasília' })
      ).toBeInTheDocument()
    );
    fireEvent.change(screen.getByLabelText('Cidade'), {
      target: { value: '5300108' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Buscar/ }));
    expect(mockPush).toHaveBeenCalledWith('/fonoaudiologia/df/brasilia');
  });

  it('should go to the state page when no city is chosen', async () => {
    render(<CitySearch />);
    fireEvent.change(screen.getByLabelText('Estado'), {
      target: { value: 'SC' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Buscar/ }));
    expect(mockPush).toHaveBeenCalledWith('/fonoaudiologia/sc');
  });
});
