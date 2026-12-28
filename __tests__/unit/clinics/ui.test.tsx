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
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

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
  ageGroups: [],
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
      allSpecialties: ['Linguagem', 'TEA', 'Fala', 'Fluência'],
      ageGroups: ['Crianças', 'Adolescentes'],
      modalities: ['Presencial', 'Online'],
      bio: 'Atendo crianças com atraso de fala.',
    },
  ],
};

describe('ClinicPublicPage', () => {
  it('should say in the hero who the clinic serves, with hours and online care', () => {
    render(
      <ClinicPublicPage
        clinic={{
          ...clinic,
          ageGroups: ['ADOLESCENTES', 'CRIANCAS'],
          amenities: ['ONLINE'],
        }}
      />
    );
    const hero = document.getElementById('inicio')!;
    expect(hero.textContent).toContain(
      'Fonoaudiologia para crianças e adolescentes em Concórdia/SC'
    );
    expect(hero.textContent).toContain('Seg. a sex., 8h às 18h');
    expect(hero.textContent).toContain('Atendimento online');
  });

  it('should keep the generic line without age groups, and show the CNPJ in the footer, not the hero', () => {
    render(<ClinicPublicPage clinic={{ ...clinic, cnpj: '11222333000181' }} />);
    const hero = document.getElementById('inicio')!;
    expect(hero.textContent).toContain(
      'Clínica de fonoaudiologia em Concórdia/SC'
    );
    expect(hero.textContent).not.toContain('CNPJ');
    expect(screen.getByRole('contentinfo').textContent).toContain(
      'CNPJ 11.222.333/0001-81'
    );
  });

  it('should show the logo as a logo, not as a person photo', () => {
    render(<ClinicPublicPage clinic={{ ...clinic, logoUrl: '/logo.webp' }} />);
    expect(screen.getByAltText('Logo da Clínica Fala')).toBeTruthy();
    expect(screen.queryByAltText('Foto de Clínica Fala')).toBeNull();
  });

  it('should explain each service in a line and say who it is for', () => {
    render(
      <ClinicPublicPage
        clinic={{
          ...clinic,
          services: ['FLUENCIA', 'LINGUAGEM'],
          ageGroups: ['CRIANCAS'],
        }}
      />
    );
    const section = document.getElementById('atendimentos')!;
    expect(section.textContent).toContain('Para crianças.');
    expect(section.textContent).toContain('Linguagem');
    expect(section.textContent).toContain(
      'Atraso para começar a falar, vocabulário e construção de frases.'
    );
    expect(section.textContent).toContain(
      'Gagueira e outras alterações no ritmo da fala.'
    );
  });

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
    // The team never links away to the therapist's own profile.
    expect(container.querySelector('a[href="/@ana.souza"]')).toBeNull();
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

    it('should open the therapist details on the page and contact the clinic about her', async () => {
      render(<ClinicPublicPage clinic={clinic} />);
      const card = screen.getByRole('button', { name: 'Conhecer Ana Souza' });
      expect(card.textContent).toContain('Linguagem · TEA');
      expect(card.textContent).toContain('CRFa 3-11387');
      expect(document.querySelector('a[href="/@ana.souza"]')).toBeNull();

      fireEvent.click(card);
      const dialog = await screen.findByRole('dialog');
      expect(dialog.textContent).toContain('Linguagem · TEA · Fala · Fluência');
      expect(dialog.textContent).toContain('Crianças · Adolescentes');
      expect(dialog.textContent).toContain('Presencial · Online');
      expect(dialog.textContent).toContain(
        'Atendo crianças com atraso de fala.'
      );
      // Themed even though it renders outside the page wrapper.
      expect(
        (dialog as HTMLElement).style.getPropertyValue('--clinic-primary')
      ).not.toBe('');

      const book = within(dialog).getByRole('link', {
        name: /Agendar com Ana Souza pela clínica/,
      });
      const target = new URL(book.getAttribute('href')!);
      expect(target.pathname).toBe('/5549999991234'); // the clinic's number
      expect(target.searchParams.get('text')).toBe(
        'Olá, vi a página da clínica e gostaria de agendar com Ana Souza.'
      );
      expect(book.getAttribute('rel')).toBe(OUTBOUND_REL);
      // No link to her profile or personal number in the popup.
      expect(dialog.querySelector('a[href^="/@"]')).toBeNull();
    });

    it('should sign the page with a small Almanaque da Fala footer line', () => {
      render(<ClinicPublicPage clinic={clinic} />);
      const footer = screen.getByRole('contentinfo');
      // The clinic first (name, address), then who built the page.
      expect(footer.textContent).toContain('Clínica Fala');
      expect(footer.textContent).toContain('Rua Dr. Maruri, 1200');
      expect(footer.textContent).toContain('Desenvolvido por');
      expect(
        within(footer).getByRole('link', {
          name: 'Almanaque da Fala, página inicial',
        })
      ).toBeTruthy();
      expect(
        within(footer).getByRole('link', { name: 'Termos de uso' })
      ).toBeTruthy();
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

  it('should warn the owner and not offer her a paid seat', () => {
    render(
      <ClinicTeam
        team={{
          seatLimit: 5,
          seatsUsed: 0,
          members: [
            {
              id: 'me',
              status: 'ACTIVE',
              isOwner: true,
              billing: 'SELF',
              pendingBilling: null,
              email: null,
              name: 'Ana Souza',
              handle: null,
              invitedAt: '2026-12-24T12:00:00.000Z',
              expiresAt: null,
              accessUntil: null,
              acceptedAt: '2026-12-25T12:00:00.000Z',
              ownSubscriptionEndsAt: null,
            },
          ],
        }}
        onChange={async () => undefined}
      />
    );
    expect(screen.getByText(/Vai adicionar a si mesma\?/)).toBeTruthy();
    expect(screen.getByText(/É você\./)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /Mudar para "A clínica paga"/ })
    ).toBeNull();
  });

  it('should show an administrator neither billing nor role controls', () => {
    const row = {
      status: 'ACTIVE' as const,
      pendingBilling: null,
      email: null,
      handle: null,
      invitedAt: '2026-12-24T12:00:00.000Z',
      expiresAt: null,
      accessUntil: null,
      acceptedAt: '2026-12-25T12:00:00.000Z',
      ownSubscriptionEndsAt: null,
    };
    const team = {
      seatLimit: 5,
      seatsUsed: 1,
      members: [
        {
          ...row,
          id: 'a',
          name: 'Ana',
          billing: 'SELF' as const,
          role: 'PROFESSIONAL' as const,
        },
        {
          ...row,
          id: 'b',
          name: 'Bia',
          billing: 'CLINIC' as const,
          role: 'ADMIN' as const,
        },
      ],
    };
    const { unmount } = render(
      <ClinicTeam team={team} viewer="admin" onChange={async () => undefined} />
    );
    expect(screen.queryByRole('button', { name: /administra/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mudar para/ })).toBeNull();
    // She may remove a professional, not another administrator.
    expect(screen.getAllByRole('button', { name: 'Remover' })).toHaveLength(1);
    unmount();

    render(<ClinicTeam team={team} onChange={async () => undefined} />);
    expect(
      screen.getByRole('button', { name: 'Tornar administradora' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Remover da administração' })
    ).toBeTruthy();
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
