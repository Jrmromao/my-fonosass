/**
 * Panel blocks of the short link (docs/specs/encurtador-perfil): "Seu link"
 * with copy and QR download (R4, R7) and "Cliques (últimos 30 dias)" (R5,
 * R7). Shared by /painel/perfil-publico and /painel/clinica.
 */
import { ClickStats } from '@/components/public-profile/ClickStats';
import { ShortLinkCard } from '@/components/public-profile/ShortLinkCard';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

describe('ShortLinkCard', () => {
  const writeText = jest.fn(async (_text: string) => undefined);

  beforeEach(() => {
    writeText.mockClear();
    Object.assign(navigator, { clipboard: { writeText } });
  });

  it('should show the short link without protocol and copy the full URL with spoken feedback', async () => {
    render(
      <ShortLinkCard url="https://almq.link/@ana.souza" handle="ana.souza" />
    );
    // Domain and @handle on separate lines (a long handle never breaks mid-word).
    expect(screen.getByText('almq.link/')).toBeTruthy();
    expect(screen.getByText('@ana.souza')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('https://almq.link/@ana.souza')
    );
    const live = await screen.findByText('Link copiado!');
    expect(live.getAttribute('aria-live')).toBe('polite');
  });

  it('should offer the QR code as a PNG download, with the link in the alt text', async () => {
    render(
      <ShortLinkCard url="https://almq.link/@talkfono" handle="talkfono" />
    );
    // QR generation is slow under jsdom (about 2 s); instant in a browser.
    const download = await screen.findByRole(
      'link',
      { name: 'Baixar QR code' },
      { timeout: 8000 }
    );
    expect(download.getAttribute('download')).toBe('qr-code-talkfono.png');
    expect(download.getAttribute('href')).toMatch(/^data:image\/png;base64,/);
    const img = screen.getByAltText('QR code do link almq.link/@talkfono');
    expect(img.getAttribute('src')).toBe(download.getAttribute('href'));
  });
});

describe('ClickStats', () => {
  const days = (counts: Record<string, number>) =>
    Array.from({ length: 30 }, (_, i) => {
      const dia = new Date(Date.UTC(2026, 10, 26 + i))
        .toISOString()
        .slice(0, 10);
      return { dia, cliques: counts[dia] ?? 0 };
    });

  const mockFetch = (body: unknown) => {
    global.fetch = jest.fn(async () => ({
      json: async () => body,
    })) as unknown as typeof fetch;
  };

  it('should show total, one bar per day and the top sources with "Direto" for direct', async () => {
    mockFetch({
      success: true,
      data: {
        total: 5,
        porDia: days({ '2026-12-24': 4, '2026-12-25': 1 }),
        origens: [
          { origem: 'instagram.com', cliques: 3 },
          { origem: '', cliques: 2 },
        ],
      },
    });
    render(<ClickStats endpoint="/api/painel/perfil-publico/cliques" />);
    expect(await screen.findByText('5')).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/painel/perfil-publico/cliques',
      { cache: 'no-store' }
    );
    const bars = screen.getByRole('list', { name: 'Cliques por dia' });
    expect(bars.querySelectorAll('li')).toHaveLength(30);
    expect(bars.textContent).toContain('24/12: 4 cliques');
    expect(bars.textContent).toContain('25/12: 1 clique');
    expect(screen.getByText('instagram.com')).toBeTruthy();
    expect(screen.getByText('Direto')).toBeTruthy();
  });

  it('should show the empty state without an error', async () => {
    mockFetch({
      success: true,
      data: { total: 0, porDia: days({}), origens: [] },
    });
    render(<ClickStats endpoint="/api/painel/clinica/cliques" />);
    expect(await screen.findByText(/Ainda não há cliques/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Cliques por dia' })).toBeNull();
  });

  it('should show the API error message', async () => {
    mockFetch({
      success: false,
      error: 'Não foi possível carregar os cliques.',
    });
    render(<ClickStats endpoint="/api/painel/clinica/cliques" />);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Não foi possível carregar os cliques.'
    );
  });
});
