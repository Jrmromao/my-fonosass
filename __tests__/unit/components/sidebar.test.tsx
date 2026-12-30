/**
 * Dashboard sidebar (DESIGN_SYSTEM.md, "Dashboard"): grouped items, one
 * current page, admin and clinic entries only for who may use them.
 */
let mockPath = '/painel';
let mockTab: string | null = null;
let mockRole = 'USER';
let mockAdministersClinic = false;
jest.mock('next/navigation', () => ({
  usePathname: () => mockPath,
  useSearchParams: () => ({ get: () => mockTab }),
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));
jest.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: null, isLoaded: true }),
}));
jest.mock('@/hooks/useUserRole', () => ({
  useUserRole: () => ({ role: mockRole }),
}));
jest.mock('@/lib/clinics/useIsClinicAdministrator', () => ({
  useIsClinicAdministrator: () => mockAdministersClinic,
}));
jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 'c' }),
}));
jest.mock('@/components/layout/MobileTabBar', () => ({
  MobileTabBar: () => null,
}));

import { Sidebar } from '@/components/layout/Sidebar';
import { render, screen, within } from '@testing-library/react';

const env = { ...process.env };
beforeEach(() => {
  mockPath = '/painel';
  mockTab = null;
  mockRole = 'USER';
  mockAdministersClinic = false;
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
  process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
  delete process.env.NEXT_PUBLIC_CLINICS_OPEN;
});
afterAll(() => {
  process.env = env;
});

const menu = () =>
  within(screen.getByRole('navigation', { name: 'Menu do painel' }));
const current = () =>
  screen
    .getAllByRole('link')
    .filter((a) => a.getAttribute('aria-current') === 'page')
    .map((a) => a.textContent);

describe('Sidebar', () => {
  it('should group the items and leave the account pages to the profile menu', () => {
    render(<Sidebar />);
    expect(menu().getByText('Materiais')).toBeTruthy();
    expect(menu().getByText('Divulgação')).toBeTruthy();
    // Both are under "Meu Perfil" in the account menu.
    expect(screen.queryByRole('link', { name: 'Configurações' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Assinatura' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Reportar problema' })
    ).toBeTruthy();
    expect(current()).toEqual(['Início']);
  });

  it('should hide admin pages and the closed clinic panel from others', () => {
    render(<Sidebar />);
    expect(screen.queryByText('Administração')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Minha clínica' })).toBeNull();
  });

  it('should show the clinic panel to a clinic administrator only', () => {
    mockAdministersClinic = true;
    render(<Sidebar />);
    expect(menu().getByRole('link', { name: 'Minha clínica' })).toBeTruthy();
    expect(screen.queryByText('Administração')).toBeNull();
  });

  it('should show them to an admin', () => {
    mockRole = 'ADMIN';
    render(<Sidebar />);
    expect(menu().getByRole('link', { name: 'Minha clínica' })).toBeTruthy();
    expect(menu().getByRole('link', { name: 'Auditoria' })).toBeTruthy();
  });

  it('should drop an empty group (profile and clinics off)', () => {
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'false';
    render(<Sidebar />);
    expect(screen.queryByText('Divulgação')).toBeNull();
  });

  it('should mark only the public profile on its page', () => {
    mockPath = '/painel/perfil-publico';
    render(<Sidebar />);
    expect(current()).toEqual(['Perfil público']);
  });
});
