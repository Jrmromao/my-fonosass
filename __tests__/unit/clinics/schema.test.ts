import {
  acceptInviteSchema,
  changeBillingSchema,
  clinicInputSchema,
  continueSchema,
  inviteSchema,
  moderateClinicSchema,
  seatLimitSchema,
  submitClinicSchema,
} from '@/lib/clinics/schema';

const valid = {
  name: '  Clínica Fala Bem ',
  handle: ' @Clinica.FalaBem ',
  cnpj: '11.222.333/0001-81',
  showCnpj: true,
  cep: '89700-000',
  street: 'Rua Dr. Maruri',
  number: '1200',
  complement: '',
  neighborhood: 'Centro',
  uf: 'SC',
  cityIbgeCode: 4204301, // Concórdia
  whatsapp: '(49) 99999-1234',
  phone: '(49) 3442-0000',
  hours: 'Seg. a sex., 8h às 18h',
  instagram: '@clinica.falabem',
  website: 'https://falabem.com.br',
  bio: 'Atendimento de "linguagem" & fala.',
};

const fieldErrors = (input: unknown) => {
  const parsed = clinicInputSchema.safeParse(input);
  expect(parsed.success).toBe(false);
  return parsed.success ? {} : parsed.error.flatten().fieldErrors;
};

describe('clinicInputSchema', () => {
  it('should accept a valid clinic, normalize ids and keep the text as typed', () => {
    expect(clinicInputSchema.parse(valid)).toMatchObject({
      name: 'Clínica Fala Bem',
      handle: 'clinica.falabem',
      cnpj: '11222333000181',
      cep: '89700000',
      whatsapp: '49999991234',
      phone: '4934420000',
      instagram: 'clinica.falabem',
      complement: undefined,
      bio: valid.bio,
    });
  });

  it('should reject an invalid CNPJ, CEP, phone and a city outside the state', () => {
    expect(
      fieldErrors({ ...valid, cnpj: '11.222.333/0001-80' }).cnpj
    ).toBeDefined();
    expect(fieldErrors({ ...valid, cep: '123' }).cep).toBeDefined();
    expect(fieldErrors({ ...valid, phone: '123' }).phone).toBeDefined();
    expect(
      fieldErrors({ ...valid, uf: 'SP', cityIbgeCode: 4204301 }).cityIbgeCode
    ).toBeDefined();
  });

  it('should reject a reserved or malformed handle', () => {
    expect(fieldErrors({ ...valid, handle: 'painel' }).handle).toBeDefined();
    expect(fieldErrors({ ...valid, handle: 'a' }).handle).toBeDefined();
  });

  it('should enforce the length limits (bio 280, hours 120)', () => {
    expect(
      clinicInputSchema.safeParse({ ...valid, bio: 'a'.repeat(280) }).success
    ).toBe(true);
    // Short intro only: the long text belongs in "Nossa história".
    expect(fieldErrors({ ...valid, bio: 'a'.repeat(281) }).bio?.[0]).toMatch(
      /até 280 caracteres.*Nossa história/
    );
    expect(
      fieldErrors({ ...valid, hours: 'a'.repeat(121) }).hours
    ).toBeDefined();
    expect(fieldErrors({ ...valid, name: '' }).name).toBeDefined();
  });

  it('should accept age groups from the closed list only, without repeats', () => {
    const ok = clinicInputSchema.safeParse({
      ...valid,
      ageGroups: ['CRIANCAS', 'ADULTOS'],
    });
    expect(ok.success && ok.data.ageGroups).toEqual(['CRIANCAS', 'ADULTOS']);
    expect(
      clinicInputSchema.safeParse({ ...valid }).success &&
        clinicInputSchema.parse({ ...valid }).ageGroups
    ).toEqual([]);
    expect(
      fieldErrors({ ...valid, ageGroups: ['GATOS'] }).ageGroups
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, ageGroups: ['CRIANCAS', 'CRIANCAS'] }).ageGroups
    ).toBeDefined();
  });

  it('should require the technical lead authorisation before publishing her name', () => {
    const lead = { ...valid, techLeadName: 'Ana', techLeadCrfa: '3-11387' };
    expect(fieldErrors(lead).techLeadAuthorized?.[0]).toMatch(/autorizou/);
    expect(
      fieldErrors({ ...lead, techLeadAuthorized: false }).techLeadAuthorized
    ).toBeDefined();
    expect(
      clinicInputSchema.safeParse({ ...lead, techLeadAuthorized: true }).success
    ).toBe(true);
    // Without a technical lead there is nothing to declare.
    expect(clinicInputSchema.safeParse(valid).success).toBe(true);
  });

  it('should reject unknown fields (strict)', () => {
    const parsed = clinicInputSchema.safeParse({ ...valid, ownerId: 'x' });
    expect(parsed.success).toBe(false);
  });

  it('should reject a non-https website', () => {
    expect(
      fieldErrors({ ...valid, website: 'javascript:alert(1)' }).website
    ).toBeDefined();
  });

  it('should validate the "Sobre" fields (story, year, technical lead, structure)', () => {
    expect(
      clinicInputSchema.parse({
        ...valid,
        story: '  Começamos em 2015.  ',
        foundedYear: 2015,
        techLeadName: 'Ana Souza',
        techLeadCrfa: 'CRFa 3-11387',
        techLeadAuthorized: true,
        amenities: ['ACESSIVEL', 'ONLINE'],
      })
    ).toMatchObject({
      story: 'Começamos em 2015.',
      foundedYear: 2015,
      techLeadCrfa: '3-11387',
      amenities: ['ACESSIVEL', 'ONLINE'],
    });
    expect(
      clinicInputSchema.parse({ ...valid, foundedYear: null }).foundedYear
    ).toBeUndefined();
    expect(
      fieldErrors({ ...valid, story: 'a'.repeat(1501) }).story
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, foundedYear: 1899 }).foundedYear
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, foundedYear: new Date().getFullYear() + 1 })
        .foundedYear
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, techLeadName: 'Ana' }).techLeadCrfa
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, techLeadCrfa: '3-11387' }).techLeadName
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, techLeadName: 'Ana', techLeadCrfa: 'abc' })
        .techLeadCrfa
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, amenities: ['CONVENIO'] }).amenities
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, amenities: ['ONLINE', 'ONLINE'] }).amenities
    ).toBeDefined();
  });

  it('should default the appearance for clients that do not send it', () => {
    expect(clinicInputSchema.parse(valid)).toMatchObject({
      theme: 'PADRAO',
      services: [],
    });
  });

  it('should accept a theme and services from the closed lists only', () => {
    expect(
      clinicInputSchema.parse({
        ...valid,
        theme: 'OCEANO',
        services: ['FALA', 'TEA'],
      })
    ).toMatchObject({ theme: 'OCEANO', services: ['FALA', 'TEA'] });
    expect(fieldErrors({ ...valid, theme: 'ROSA' }).theme).toBeDefined();
    expect(fieldErrors({ ...valid, theme: '#ff0000' }).theme).toBeDefined();
    expect(
      fieldErrors({ ...valid, services: ['Terapia milagrosa'] }).services
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, services: ['FALA', 'FALA'] }).services
    ).toBeDefined();
    expect(
      fieldErrors({ ...valid, services: Array(11).fill('FALA') }).services
    ).toBeDefined();
  });
});

describe('other clinic schemas', () => {
  it('should require explicit consent to submit', () => {
    expect(submitClinicSchema.safeParse({}).success).toBe(false);
    expect(submitClinicSchema.safeParse({ consent: true }).success).toBe(true);
  });

  it('should lower-case the invite e-mail and default to "A clínica paga"', () => {
    expect(inviteSchema.parse({ email: ' Ana@Example.COM ' })).toEqual({
      email: 'ana@example.com',
      billing: 'CLINIC',
    });
    expect(inviteSchema.safeParse({ email: 'nao-e-email' }).success).toBe(
      false
    );
    expect(
      inviteSchema.safeParse({ email: 'a@b.com', billing: 'FREE' }).success
    ).toBe(false);
  });

  it('should validate billing changes, acceptance and the continuation choice', () => {
    expect(changeBillingSchema.safeParse({ billing: 'SELF' }).success).toBe(
      true
    );
    expect(changeBillingSchema.safeParse({}).success).toBe(false);
    expect(acceptInviteSchema.safeParse({}).success).toBe(true);
    expect(
      acceptInviteSchema.safeParse({ confirmOwnCancel: true }).success
    ).toBe(true);
    expect(
      acceptInviteSchema.safeParse({ confirmOwnCancel: false }).success
    ).toBe(false);
    expect(acceptInviteSchema.safeParse({ keepOwn: true }).success).toBe(true);
    expect(
      acceptInviteSchema.safeParse({ keepOwn: true, confirmOwnCancel: true })
        .success
    ).toBe(false);
    expect(continueSchema.safeParse({ choice: 'FREE_ACCOUNT' }).success).toBe(
      true
    );
    expect(continueSchema.safeParse({ choice: 'DELETE' }).success).toBe(false);
  });

  it('should bound the seat limit and require a reason to reject', () => {
    expect(seatLimitSchema.safeParse({ seatLimit: 0 }).success).toBe(false);
    expect(seatLimitSchema.safeParse({ seatLimit: 101 }).success).toBe(false);
    expect(seatLimitSchema.safeParse({ seatLimit: 5 }).success).toBe(true);
    expect(moderateClinicSchema.safeParse({ action: 'reject' }).success).toBe(
      false
    );
    expect(
      moderateClinicSchema.safeParse({
        action: 'reject',
        reason: 'CNPJ não confere',
      }).success
    ).toBe(true);
    expect(moderateClinicSchema.safeParse({ action: 'delete' }).success).toBe(
      false
    );
  });
});
