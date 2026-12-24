import { SocialLinks } from '@/components/public-profile/SocialLinks';
import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { publicProfileInputSchema } from '@/lib/public-profile/schema';
import {
  instagramUrl,
  normalizeInstagram,
  normalizeWebsite,
  OUTBOUND_REL,
  websiteLabel,
} from '@/lib/public-profile/social';
import { render } from '@testing-library/react';

describe('normalizeInstagram', () => {
  it.each([
    ['@Ana.Fono', 'ana.fono'],
    ['ana_fono', 'ana_fono'],
    ['instagram.com/ana.fono', 'ana.fono'],
    ['https://www.instagram.com/ana.fono/?hl=pt-br', 'ana.fono'],
    ['https://instagram.com/ana.fono#x', 'ana.fono'],
  ])('should accept %p as %p', (input, expected) => {
    expect(normalizeInstagram(input)).toBe(expected);
  });

  it.each([
    '',
    'ana fono',
    'ana..fono',
    '.ana',
    'a'.repeat(31),
    'https://instagram.com/p/abc',
    'https://evil.com/ana',
    'açaí',
  ])('should reject %p', (input) => {
    expect(normalizeInstagram(input)).toBeNull();
  });

  it('should build the URL itself', () => {
    expect(instagramUrl('ana.fono')).toBe(
      'https://www.instagram.com/ana.fono/'
    );
  });
});

describe('normalizeWebsite', () => {
  it.each([
    ['fonoana.com.br', 'https://fonoana.com.br'],
    ['http://www.fonoana.com.br/', 'https://www.fonoana.com.br'],
    ['https://fonoana.com.br/sobre#topo', 'https://fonoana.com.br/sobre'],
  ])('should normalize %p to %p', (input, expected) => {
    expect(normalizeWebsite(input)).toEqual({ url: expected });
  });

  it.each([
    ['javascript:alert(1)', /https|válido/],
    ['ftp://fonoana.com.br', /https/],
    ['https://user:pass@fonoana.com.br', /válido/],
    ['http://192.168.0.1', /válido/],
    ['localhost', /válido/],
    ['bit.ly/abc', /encurtado/],
    ['instagram.com/ana', /Instagram/],
    ['wa.me/5548999999999', /WhatsApp/],
    [`https://fonoana.com.br/${'a'.repeat(220)}`, /200/],
  ])('should reject %p', (input, message) => {
    const result = normalizeWebsite(input);
    expect('error' in result && result.error).toMatch(message);
  });

  it('should label a site by its domain', () => {
    expect(websiteLabel('https://www.fonoana.com.br/inicio')).toBe(
      'fonoana.com.br'
    );
  });
});

describe('profile schema with social links', () => {
  const base = {
    username: 'ana.souza',
    displayName: 'Ana Souza',
    crfa: '3-11387',
    uf: 'SC',
    cityIbgeCode: 4205407,
    specialties: ['LINGUAGEM'],
    ageGroups: ['CRIANCAS'],
    modalities: ['PRESENCIAL'],
    whatsapp: '(48) 99192-7516',
  };

  it('should normalize both links and treat empty ones as absent', () => {
    expect(
      publicProfileInputSchema.parse({
        ...base,
        instagram: '@Ana.Fono',
        website: 'fonoana.com.br',
      })
    ).toMatchObject({
      instagram: 'ana.fono',
      website: 'https://fonoana.com.br',
    });
    const empty = publicProfileInputSchema.parse({
      ...base,
      instagram: ' ',
      website: '',
    });
    expect(empty.instagram).toBeUndefined();
    expect(empty.website).toBeUndefined();
  });

  it('should reject invalid links with field errors', () => {
    const parsed = publicProfileInputSchema.safeParse({
      ...base,
      instagram: 'ana fono',
      website: 'bit.ly/x',
    });
    expect(parsed.success).toBe(false);
    const fields = parsed.success ? {} : parsed.error.flatten().fieldErrors;
    expect(fields.instagram).toBeDefined();
    expect(fields.website).toBeDefined();
  });
});

describe('SEO of outbound links', () => {
  it('should mark every outbound link on the profile as nofollow + ugc', () => {
    const { container } = render(
      <>
        <SocialLinks instagram="ana.fono" website="https://fonoana.com.br" />
        <WhatsAppButton whatsapp="48991927516" />
      </>
    );
    const links = Array.from(container.querySelectorAll('a'));
    expect(links).toHaveLength(3);
    for (const a of links) {
      const rel = a.getAttribute('rel') ?? '';
      expect([a.href, rel]).toEqual([a.href, OUTBOUND_REL]);
      expect(rel.split(' ')).toEqual(
        expect.arrayContaining(['nofollow', 'ugc', 'noopener'])
      );
      expect(a.getAttribute('target')).toBe('_blank');
    }
  });

  it('should render nothing without links', () => {
    const { container } = render(
      <SocialLinks instagram={null} website={null} />
    );
    expect(container.innerHTML).toBe('');
  });
});
