/**
 * @jest-environment jsdom
 */
import NotFound from '@/app/not-found';
import { MissingHandleTitle } from '@/components/public-profile/MissingHandleTitle';
import { render, screen } from '@testing-library/react';

jest.mock('@/components/layout/SharedNavbar', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/layout/LandingFooter', () => ({
  __esModule: true,
  default: () => null,
}));

// jest.setup replaces window.location with a plain mock object.
const visit = (pathname: string) => {
  window.location.pathname = pathname;
};
const title = () => screen.getByRole('heading', { level: 1 }).textContent;

describe('MissingHandleTitle', () => {
  it.each(['/@eli', '/fono/eli'])('should name the handle of %s', (path) => {
    visit(path);
    render(<MissingHandleTitle />);
    expect(title()).toBe('Não encontramos @eli');
  });

  it('should not echo text that cannot be a handle', () => {
    visit('/@ligue%20para%200800');
    render(<MissingHandleTitle />);
    expect(title()).toBe('Não encontramos este perfil');
  });
});

describe('root 404', () => {
  it('should send visitors to the home page, not the dashboard', () => {
    render(<NotFound />);
    const hrefs = screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/');
    expect(hrefs).not.toContain('/painel');
  });
});
