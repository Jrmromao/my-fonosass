/**
 * Clinic UI (docs/specs/clinicas): the public page keeps SEO controlled
 * (R6, R9), the CNPJ only shows when chosen (R10); the professional can
 * only accept "A clínica paga" over an own subscription after confirming
 * (R4c); the owner cannot offer a paid seat when seats are full (R4a);
 * legal pages: legal.test.tsx.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('next/navigation', () => ({
  usePathname: () => '/painel',
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/components/layout/SharedNavbar', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/layout/LandingFooter', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 'csrf-1' }),
}));

import {
  ClinicPublicPage,
  clinicJsonLd,
} from '@/components/clinics/ClinicPublicPage';
import { ClinicTeam } from '@/components/clinics/ClinicTeam';
import { CLINIC_WHATSAPP_GREETING } from '@/lib/clinics/options';
import { MyClinics } from '@/components/clinics/MyClinics';
import type { PublicClinicView } from '@/lib/clinics/service';
import { OUTBOUND_REL } from '@/lib/public-profile/social';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const clinic: PublicClinicView = {
  id: 'c1',
  handle: 'clinica.fala',
  name: 'Clínica Fala',
  cnpj: null,
  street: 'Rua Dr. Maruri',
  number: '1200',
  complement: 'Sala 3',
  neighborhood: 'Centro',
  cep: '89700000',
  uf: 'SC',
  cityIbgeCode: 4204301,
  cityName: 'Concórdia',
  citySlug: 'concordia',
  whatsapp: '49999991234',
  phone: '4934420000',
  hours: 'Seg. a sex., 8h às 18h',
  instagram: 'clinica.fala',
  website: 'https://falabem.com.br',
  bio: 'Atendimento infantil.',
  logoUrl: null,
  theme: 'PADRAO',
  services: [],
  coverUrl: null,
  story: null,
  foundedYear: null,
  techLead: null,
  amenities: [],
  photos: [],
  updatedAt: new Date(),
  team: [
    {
      slug: 'ana.souza',
      displayName: 'Ana Souza',
      crfa: '3-11387',
      photoUrl: null,
      specialties: ['Linguagem', 'TEA'],
    },
  ],
};

describe('ClinicPublicPage', () => {
  it('should open WhatsApp with the clinic greeting on every button, never "perfil" or Almanaque', () => {
    render(<ClinicPublicPage clinic={clinic} />);
    const links = [
      ...document.querySelectorAll<HTMLAnchorElement>(
        'a[href^="https://wa.me/"]'
      ),
    ];
    expect(links.length).toBeGreaterThanOrEqual(3);
    for (const link of links) {
      const text = new URL(link.href).searchParams.get('text') ?? '';
      expect(text).toBe(CLINIC_WHATSAPP_GREETING);
      expect(text).not.toMatch(/perfil|Almanaque/i);
    }
  });

  it('should label the share button as the page, not a profile', () => {
    render(<ClinicPublicPage clinic={clinic} />);
    expect(
      screen.getByRole('button', { name: 'Compartilhar página' })
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Compartilhar perfil' })
    ).toBeNull();
  });

  it('should send every outbound link with nofollow and keep the address as text', () => {
    const { container } = render(<ClinicPublicPage clinic={clinic} />);
    const outbound = [...container.querySelectorAll('a[href^="http"]')].filter(
      (a) => !a.getAttribute('href')!.includes('almanaquedafala')
    );
    expect(outbound.length).toBeGreaterThanOrEqual(3); // maps, whatsapp, instagram, site
    for (const a of outbound) expect(a.getAttribute('rel')).toBe(OUTBOUND_REL);
    const directions = screen.getAllByRole('link', { name: /Como chegar/ });
    expect(directions.length).toBeGreaterThanOrEqual(1);
    for (const link of directions) {
      expect(link.getAttribute('href')).toContain(
        'google.com/maps/search/?api=1&query='
      );
      expect(link.getAttribute('rel')).toBe(OUTBOUND_REL);
    }
    expect(container.textContent).toContain(
      'Rua Dr. Maruri, 1200, Sala 3 - Centro, Concórdia - SC, 89700-000'
    );
    expect(
      screen.getByRole('link', { name: /Ana Souza/ }).getAttribute('href')
    ).toBe('/@ana.souza');
  });

  it('should hide the CNPJ unless the clinic chose to show it', () => {
    const { container, rerender } = render(
      <ClinicPublicPage clinic={clinic} />
    );
    expect(container.textContent).not.toContain('CNPJ');
    rerender(
      <ClinicPublicPage clinic={{ ...clinic, cnpj: '11222333000181' }} />
    );
    expect(container.textContent).toContain('CNPJ 11.222.333/0001-81');
  });

  it('should build JSON-LD without sameAs or outbound links', () => {
    const json = JSON.stringify(clinicJsonLd(clinic));
    expect(json).toContain('"@type":"MedicalClinic"');
    expect(json).not.toContain('sameAs');
    expect(json).not.toContain('instagram');
    expect(json).not.toContain('falabem');
  });

  describe('site layout (docs/specs/clinica-site, D8)', () => {
    it("should use the clinic's own header, not the Almanaque menu", () => {
      render(<ClinicPublicPage clinic={clinic} />);
      const banner = screen.getAllByRole('banner')[0];
      expect(banner.textContent).toContain('Clínica Fala');
      expect(banner.textContent).not.toMatch(/Biblioteca|Planos|Blog/);
      expect(
        screen.getByRole('heading', { level: 1, name: 'Clínica Fala' })
      ).toBeTruthy();
    });

    it('should show tabs only for sections with content, as anchors on the same page', () => {
      const { rerender } = render(
        <ClinicPublicPage clinic={{ ...clinic, team: [] }} />
      );
      const nav = screen.getAllByRole('navigation', {
        name: 'Seções da página',
      })[0];
      const labels = [...nav.querySelectorAll('a')].map((a) => a.textContent);
      expect(labels).toEqual(['Início', 'Contato']);
      for (const a of nav.querySelectorAll('a')) {
        expect(a.getAttribute('href')).toMatch(/^#/);
        expect(
          document.getElementById(a.getAttribute('href')!.slice(1))
        ).not.toBeNull();
      }
      rerender(<ClinicPublicPage clinic={{ ...clinic, services: ['FALA'] }} />);
      const full = screen.getAllByRole('navigation', {
        name: 'Seções da página',
      })[0];
      expect([...full.querySelectorAll('a')].map((a) => a.textContent)).toEqual(
        ['Início', 'Atendimentos', 'Equipe', 'Contato']
      );
      expect(
        full.querySelector('a[aria-current="location"]')?.textContent
      ).toBe('Início');
    });

    it('should show team cards with areas and a link to each profile', () => {
      render(<ClinicPublicPage clinic={clinic} />);
      const card = screen.getByRole('link', { name: /Ana Souza/ });
      expect(card.getAttribute('href')).toBe('/@ana.souza');
      expect(card.textContent).toContain('Linguagem · TEA');
      expect(card.textContent).toContain('CRFa 3-11387');
    });

    it('should sign the page with a small Almanaque da Fala footer line', () => {
      render(<ClinicPublicPage clinic={clinic} />);
      const footer = screen.getByRole('contentinfo');
      expect(footer.textContent).toContain(
        'Página criada com Almanaque da Fala'
      );
      expect(footer.textContent).toContain('Fonoaudiologia em Concórdia/SC');
    });
  });

  describe('Sobre tab (docs/specs/clinica-site, R6)', () => {
    it('should not show the tab or section without content', () => {
      render(<ClinicPublicPage clinic={clinic} />);
      expect(document.getElementById('sobre')).toBeNull();
    });

    it('should show story, year, technical lead, structure and photos', () => {
      render(
        <ClinicPublicPage
          clinic={{
            ...clinic,
            story: 'Começamos em 2015 com uma sala.',
            foundedYear: 2015,
            techLead: { name: 'Ana Souza', crfa: '3-11387' },
            amenities: ['ACESSIVEL', 'SALA_INFANTIL'],
            photos: [
              { id: 'p1', url: '/api/clinicas/fotos/clinica.fala/p1' },
              { id: 'p2', url: '/api/clinicas/fotos/clinica.fala/p2' },
            ],
          }}
        />
      );
      const nav = screen.getAllByRole('navigation', {
        name: 'Seções da página',
      })[0];
      expect(
        [...nav.querySelectorAll('a')].map((a) => a.textContent)
      ).toContain('Sobre');
      const sobre = document.getElementById('sobre')!;
      expect(sobre.textContent).toContain('Começamos em 2015 com uma sala.');
      expect(sobre.textContent).toContain('Atendendo desde2015');
      expect(sobre.textContent).toContain('Responsável técnica');
      expect(sobre.textContent).toContain('CRFa 3-11387');
      expect(sobre.textContent).toContain('Acessível para cadeira de rodas');
      expect(sobre.textContent).toContain('Sala de espera infantil');
      const photos = sobre.querySelectorAll('img');
      expect(photos).toHaveLength(2);
      expect(photos[0].getAttribute('alt')).toBe(
        'Foto 1 do espaço da Clínica Fala'
      );
      // Carousel: arrows and one dot per photo; the first dot is current.
      expect(
        screen.getByRole('region', {
          name: 'Fotos do espaço da Clínica Fala',
        })
      ).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Próxima foto' })).toBeTruthy();
      expect(
        screen
          .getByRole('button', { name: 'Ir para a foto 1' })
          .getAttribute('aria-current')
      ).toBe('true');
      expect(
        screen
          .getByRole('button', { name: 'Ir para a foto 2' })
          .getAttribute('aria-current')
      ).toBeNull();
    });

    it('should put photos and facts side by side, and the story below across the width', () => {
      render(
        <ClinicPublicPage
          clinic={{
            ...clinic,
            story: 'Começamos em 2015.',
            foundedYear: 2015,
            photos: [{ id: 'p1', url: '/api/clinicas/fotos/clinica.fala/p1' }],
          }}
        />
      );
      const carousel = screen.getByRole('region', {
        name: 'Fotos do espaço da Clínica Fala',
      });
      const facts = document.getElementById('sobre')!.querySelector('dl')!;
      const story = screen.getByText('Começamos em 2015.');
      // Row 1: photos and facts (similar heights, no empty column).
      const row = carousel.parentElement!.parentElement!;
      expect(row.className).toContain('lg:grid-cols-2');
      expect(row.contains(facts)).toBe(true);
      // Row 2: the story, outside that row (a long story no longer stretches it).
      expect(row.contains(story)).toBe(false);
      expect(
        row.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it('should show the facts above a long story, next to the photos', () => {
      render(
        <ClinicPublicPage
          clinic={{
            ...clinic,
            story: 'Uma história longa.',
            foundedYear: 1989,
            photos: [{ id: 'p1', url: '/api/clinicas/fotos/clinica.fala/p1' }],
          }}
        />
      );
      const facts = document.getElementById('sobre')!.querySelector('dl')!;
      const story = screen.getByText('Uma história longa.');
      expect(facts.textContent).toContain('1989');
      expect(
        facts.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it('should show a single photo without carousel controls', () => {
      render(
        <ClinicPublicPage
          clinic={{
            ...clinic,
            photos: [{ id: 'p1', url: '/api/clinicas/fotos/clinica.fala/p1' }],
          }}
        />
      );
      expect(
        document.getElementById('sobre')!.querySelectorAll('img')
      ).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Próxima foto' })).toBeNull();
    });

    it('should leave out the side box when only the story is filled', () => {
      render(
        <ClinicPublicPage clinic={{ ...clinic, story: 'Só a história.' }} />
      );
      expect(document.getElementById('sobre')!.querySelector('dl')).toBeNull();
    });
  });

  describe('appearance (docs/specs/clinica-site)', () => {
    it('should apply the chosen theme as CSS variables on the page wrapper', () => {
      const { container } = render(
        <ClinicPublicPage clinic={{ ...clinic, theme: 'OCEANO' }} />
      );
      const wrapper = container.firstElementChild as HTMLElement;
      expect(wrapper.style.getPropertyValue('--clinic-primary')).toBe(
        '#0369a1'
      );
      expect(wrapper.style.getPropertyValue('--clinic-soft')).toBe('#e0f2fe');
    });

    it('should keep the WhatsApp button in the WhatsApp green in every theme', () => {
      render(<ClinicPublicPage clinic={{ ...clinic, theme: 'AMETISTA' }} />);
      for (const link of screen.getAllByRole('link', {
        name: /Falar no WhatsApp/,
      })) {
        expect(link.className).toContain('bg-whatsapp-700');
      }
    });

    it('should show the cover as a decorative image, and nothing without one', () => {
      const { container, rerender } = render(
        <ClinicPublicPage clinic={clinic} />
      );
      expect(
        container.querySelector('img[src*="/api/clinicas/capa/"]')
      ).toBeNull();
      rerender(
        <ClinicPublicPage
          clinic={{
            ...clinic,
            coverUrl: '/api/clinicas/capa/clinica.fala?v=abc',
          }}
        />
      );
      const cover = container.querySelector('img[src*="/api/clinicas/capa/"]');
      expect(cover).not.toBeNull();
      expect(cover!.getAttribute('alt')).toBe('');
    });

    it('should list "Atendimentos" with pt-BR labels, and hide the section when empty', () => {
      const { rerender } = render(<ClinicPublicPage clinic={clinic} />);
      expect(
        screen.queryByRole('heading', { name: 'Atendimentos' })
      ).toBeNull();
      rerender(
        <ClinicPublicPage
          clinic={{
            ...clinic,
            services: ['MOTRICIDADE_OROFACIAL', 'FLUENCIA'],
          }}
        />
      );
      expect(
        screen.getByRole('heading', { name: 'Atendimentos' })
      ).toBeTruthy();
      expect(screen.getByText('Motricidade orofacial')).toBeTruthy();
      expect(screen.getByText('Fluência')).toBeTruthy();
    });

    it('should show the preview banner and drop the structured data in a preview', () => {
      const { container, rerender } = render(
        <ClinicPublicPage clinic={clinic} />
      );
      expect(
        container.querySelectorAll('script[type="application/ld+json"]')
      ).toHaveLength(2);
      rerender(
        <ClinicPublicPage
          clinic={clinic}
          previewBanner={<p>Prévia da página</p>}
        />
      );
      expect(screen.getByText('Prévia da página')).toBeTruthy();
      expect(
        container.querySelectorAll('script[type="application/ld+json"]')
      ).toHaveLength(0);
    });

    it('should leave the JSON-LD unchanged by theme, cover and services', () => {
      const plain = JSON.stringify(clinicJsonLd(clinic));
      const custom = JSON.stringify(
        clinicJsonLd({
          ...clinic,
          theme: 'TERRA',
          services: ['FALA'],
          coverUrl: '/api/clinicas/capa/clinica.fala?v=abc',
        })
      );
      expect(custom).toBe(plain);
    });
  });
});

describe('MyClinics', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  const invitesResponse = (ownEnds: string | null) => ({
    success: true,
    data: {
      invites: [
        {
          id: 'm1',
          clinicId: 'c1',
          clinicName: 'Clínica Fala',
          clinicHandle: 'clinica.fala',
          billing: 'CLINIC',
          billingChange: false,
          expiresAt: '2027-01-07T12:00:00.000Z',
          ownSubscriptionEndsAt: ownEnds,
        },
      ],
      clinics: [],
    },
  });

  it('should require the confirmation before accepting over an own subscription, and send it', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => invitesResponse('2027-01-20T12:00:00.000Z'),
    });
    render(<MyClinics />);
    const accept = await screen.findByRole('button', { name: 'Aceitar' });
    expect(screen.getByText(/Sua assinatura será cancelada em/)).toBeTruthy();
    expect(screen.getByText('20/01/2027')).toBeTruthy();
    expect((accept as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('checkbox'));
    expect((accept as HTMLButtonElement).disabled).toBe(false);
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ success: true, data: { accepted: true } }),
    });
    fetchMock.mockResolvedValueOnce({
      json: async () => invitesResponse(null),
    });
    fireEvent.click(accept);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/painel/convites-clinica/m1/aceitar',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ confirmOwnCancel: true }),
          headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf-1' }),
        })
      )
    );
  });

  it('should let her join keeping her own subscription, without the confirmation box', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => invitesResponse('2027-01-20T12:00:00.000Z'),
    });
    render(<MyClinics />);
    const keep = await screen.findByRole('button', {
      name: 'Entrar e manter a minha assinatura',
    });
    expect((keep as HTMLButtonElement).disabled).toBe(false);
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ success: true, data: {} }),
    });
    fetchMock.mockResolvedValueOnce({
      json: async () => invitesResponse(null),
    });
    fireEvent.click(keep);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/painel/convites-clinica/m1/aceitar',
        expect.objectContaining({ body: JSON.stringify({ keepOwn: true }) })
      )
    );
  });

  it('should not offer "manter a minha assinatura" to someone without one', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => invitesResponse(null),
    });
    render(<MyClinics />);
    await screen.findByRole('button', { name: 'Aceitar' });
    expect(
      screen.queryByRole('button', {
        name: 'Entrar e manter a minha assinatura',
      })
    ).toBeNull();
  });

  it('should accept without confirmation when there is no own subscription', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => invitesResponse(null),
    });
    render(<MyClinics />);
    const accept = await screen.findByRole('button', { name: 'Aceitar' });
    expect((accept as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(/Sua assinatura será cancelada/)).toBeNull();
  });

  it('should ask "quer continuar?" with the three choices and say nothing is deleted by default', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({
        success: true,
        data: {
          invites: [],
          clinics: [
            {
              id: 'm2',
              clinicId: 'c1',
              clinicName: 'Clínica Fala',
              clinicHandle: 'clinica.fala',
              status: 'ACTIVE',
              billing: 'CLINIC',
              accessUntil: new Date(Date.now() + 5 * 86_400_000).toISOString(),
              continuationAskedAt: new Date().toISOString(),
              continuationChoice: null,
              canKeepOwn: false,
            },
          ],
        },
      }),
    });
    render(<MyClinics />);
    expect(
      await screen.findByRole('button', { name: 'Assinar por conta própria' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Continuar com a conta gratuita' })
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Excluir minha conta' })
        .getAttribute('href')
    ).toBe('/painel/perfil?tab=privacidade');
    expect(
      screen.getByText(/Nada é apagado nem cobrado sem você pedir/)
    ).toBeTruthy();
  });

  it('should render nothing when there are no invitations or clinics', async () => {
    fetchMock.mockResolvedValueOnce({
      json: async () => ({ success: true, data: { invites: [], clinics: [] } }),
    });
    const { container } = render(<MyClinics />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container.innerHTML).toBe('');
  });
});

describe('ClinicTeam', () => {
  it('should show the clinic how billing turned out after she accepted', () => {
    const base = {
      status: 'ACTIVE' as const,
      pendingBilling: null,
      email: null,
      handle: null,
      invitedAt: '2026-12-24T12:00:00.000Z',
      expiresAt: null,
      accessUntil: null,
    };
    render(
      <ClinicTeam
        team={{
          seatLimit: 5,
          seatsUsed: 1,
          members: [
            {
              ...base,
              id: 'm1',
              billing: 'CLINIC',
              name: 'Ana Souza',
              acceptedAt: '2026-12-25T12:00:00.000Z',
              ownSubscriptionEndsAt: '2027-01-20T12:00:00.000Z',
            },
            {
              ...base,
              id: 'm2',
              billing: 'SELF',
              name: 'Bia Lima',
              acceptedAt: '2026-12-25T12:00:00.000Z',
              ownSubscriptionEndsAt: null,
            },
          ],
        }}
        onChange={async () => undefined}
      />
    );
    expect(
      screen.getByText(
        /Assinatura própria até 20\/01\/2027; depois, acesso pela clínica/
      )
    ).toBeTruthy();
    expect(screen.getByText(/Na equipe desde 25\/12\/2026/)).toBeTruthy();
  });

  it('should not offer "A clínica paga" when the seats are full', () => {
    render(
      <ClinicTeam
        team={{ seatLimit: 1, seatsUsed: 1, members: [] }}
        onChange={async () => undefined}
      />
    );
    expect(screen.getByText('1 de 1 vagas em uso')).toBeTruthy();
    const paid = screen.getByRole('radio', {
      name: /A clínica paga/,
    }) as HTMLInputElement;
    expect(paid.disabled).toBe(true);
    expect(screen.getByText(/Vagas esgotadas/)).toBeTruthy();
  });

  it('should show an invited e-mail, never whether it has an account', () => {
    render(
      <ClinicTeam
        team={{
          seatLimit: 5,
          seatsUsed: 1,
          members: [
            {
              id: 'm1',
              status: 'INVITED',
              billing: 'CLINIC',
              pendingBilling: null,
              email: 'bia@example.com',
              name: null,
              handle: null,
              invitedAt: '2026-12-24T12:00:00.000Z',
              expiresAt: '2027-01-07T12:00:00.000Z',
              accessUntil: null,
              acceptedAt: null,
              ownSubscriptionEndsAt: null,
            },
          ],
        }}
        onChange={async () => undefined}
      />
    );
    expect(screen.getByText('bia@example.com')).toBeTruthy();
    expect(screen.getByText(/Convite pendente até 07\/01\/2027/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Cancelar convite' })
    ).toBeTruthy();
  });
});
