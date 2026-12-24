import {
  cityFiltersSchema,
  moderateSchema,
  publicProfileInputSchema,
  publishSchema,
} from '@/lib/public-profile/schema';

const valid = {
  username: ' @Ana.Souza ',
  displayName: '  Ana Luíza Souza ',
  crfa: 'CRFa 3-11387',
  uf: 'SC',
  cityIbgeCode: 4205407,
  neighborhood: 'Trindade',
  specialties: ['LINGUAGEM', 'FALA', 'LINGUAGEM'],
  ageGroups: ['CRIANCAS'],
  modalities: ['PRESENCIAL', 'ONLINE'],
  bio: 'Atendo crianças com atraso de fala, com "brincadeiras" e -- muito afeto.',
  whatsapp: '(48) 99192-7516',
  includeFamilyPage: false,
};

const fieldErrors = (input: unknown) => {
  const parsed = publicProfileInputSchema.safeParse(input);
  expect(parsed.success).toBe(false);
  return parsed.success ? {} : parsed.error.flatten().fieldErrors;
};

describe('publicProfileInputSchema', () => {
  it('should accept a valid profile, trim and normalize it, and keep the text as typed', () => {
    const parsed = publicProfileInputSchema.parse(valid);
    expect(parsed).toMatchObject({
      username: 'ana.souza',
      displayName: 'Ana Luíza Souza',
      crfa: '3-11387',
      whatsapp: '48991927516',
      specialties: ['LINGUAGEM', 'FALA'],
      includeFamilyPage: false,
      bio: valid.bio,
    });
  });

  it('should turn empty optional fields into undefined and default the family page to on', () => {
    const { includeFamilyPage: _drop, ...rest } = valid;
    const parsed = publicProfileInputSchema.parse({
      ...rest,
      neighborhood: '  ',
      bio: '',
    });
    expect(parsed.neighborhood).toBeUndefined();
    expect(parsed.bio).toBeUndefined();
    expect(parsed.includeFamilyPage).toBe(true);
  });

  it('should reject a city that is not in the chosen UF', () => {
    expect(fieldErrors({ ...valid, uf: 'SP' }).cityIbgeCode).toBeDefined();
  });

  it('should reject an invalid CRFa and WhatsApp with pt-BR messages', () => {
    const errors = fieldErrors({ ...valid, crfa: 'abc', whatsapp: '123' });
    expect(errors.crfa?.[0]).toMatch(/CRFa/);
    expect(errors.whatsapp?.[0]).toMatch(/WhatsApp/);
  });

  it('should require at least one specialty, age group and modality', () => {
    const errors = fieldErrors({
      ...valid,
      specialties: [],
      ageGroups: [],
      modalities: [],
    });
    expect(errors.specialties).toBeDefined();
    expect(errors.ageGroups).toBeDefined();
    expect(errors.modalities).toBeDefined();
  });

  it('should reject unknown options and too many specialties', () => {
    expect(
      fieldErrors({ ...valid, specialties: ['CURA'] }).specialties
    ).toBeDefined();
    expect(
      fieldErrors({
        ...valid,
        specialties: [
          'LINGUAGEM',
          'FALA',
          'VOZ',
          'DISFAGIA',
          'TEA',
          'AUDIOLOGIA',
          'FLUENCIA',
        ],
      }).specialties
    ).toBeDefined();
  });

  it('should reject a bio over 600 characters', () => {
    expect(fieldErrors({ ...valid, bio: 'a'.repeat(601) }).bio).toBeDefined();
  });

  it('should reject extra fields (no slug, published or userId from the client)', () => {
    for (const extra of [{ slug: 'x' }, { published: true }, { userId: 'u' }]) {
      expect(
        publicProfileInputSchema.safeParse({ ...valid, ...extra }).success
      ).toBe(false);
    }
  });
});

describe('publishSchema / moderateSchema', () => {
  it('should require consent to be exactly true', () => {
    expect(publishSchema.safeParse({ consent: true }).success).toBe(true);
    expect(publishSchema.safeParse({ consent: false }).success).toBe(false);
    expect(publishSchema.safeParse({}).success).toBe(false);
  });

  it('should require a boolean blocked flag', () => {
    expect(moderateSchema.safeParse({ blocked: true }).success).toBe(true);
    expect(moderateSchema.safeParse({ blocked: 'yes' }).success).toBe(false);
  });
});

describe('cityFiltersSchema', () => {
  it('should ignore invalid filters instead of failing the page', () => {
    expect(
      cityFiltersSchema.parse({
        especialidade: 'X',
        modalidade: 'Y',
        pagina: 'abc',
      })
    ).toEqual({
      pagina: 1,
    });
  });

  it('should keep valid filters', () => {
    expect(
      cityFiltersSchema.parse({
        especialidade: 'TEA',
        modalidade: 'ONLINE',
        pagina: '2',
      })
    ).toEqual({
      especialidade: 'TEA',
      modalidade: 'ONLINE',
      pagina: 2,
    });
  });
});
