/**
 * @jest-environment node
 */
import {
  recordConsentSchema,
  withdrawConsentSchema,
} from '@/lib/consent/requestSchemas';
import {
  createResourceSchema,
  rateResourceSchema,
  safeUrl,
  updateResourceSchema,
} from '@/lib/resources/requestSchemas';

// Validation that replaced the character-stripping `validateInput` in the
// resource and consent routes: text is kept as typed, risky values refused.

const RESOURCE = {
  title: `Guarda-chuva: atividade da "D'Ávila"`,
  description: 'Descrição com transcrição <b>e</b> prescrição; fácil -- ok',
  type: 'WORKSHEET',
  category: 'Fonema',
  ageGroup: '4-6 anos',
  downloadUrl: 'https://cdn.example.com/a.pdf',
  viewUrl: '/recursos-gratuitos/x',
};

describe('createResourceSchema', () => {
  it('keeps text exactly as typed (quotes, hyphens, accents, "script")', () => {
    const data = createResourceSchema.parse(RESOURCE);
    expect(data.title).toBe(RESOURCE.title);
    expect(data.description).toBe(RESOURCE.description);
  });

  it('applies defaults', () => {
    expect(createResourceSchema.parse(RESOURCE)).toMatchObject({
      tags: [],
      isFree: true,
      isPublished: true,
      isFeatured: false,
    });
  });

  it('keeps tags as an array', () => {
    expect(
      createResourceSchema.parse({ ...RESOURCE, tags: ['fonema-r', 'casa'] })
        .tags
    ).toEqual(['fonema-r', 'casa']);
  });

  it('refuses missing fields, unknown types and unknown keys', () => {
    expect(
      createResourceSchema.safeParse({ ...RESOURCE, title: '' }).success
    ).toBe(false);
    expect(
      createResourceSchema.safeParse({ ...RESOURCE, type: 'EXE' }).success
    ).toBe(false);
    expect(
      createResourceSchema.safeParse({ ...RESOURCE, createdById: 'someone' })
        .success
    ).toBe(false);
    expect(
      createResourceSchema.safeParse({ ...RESOURCE, downloadCount: 9999 })
        .success
    ).toBe(false);
  });

  it('bounds lengths and tag counts', () => {
    expect(
      createResourceSchema.safeParse({ ...RESOURCE, title: 'x'.repeat(201) })
        .success
    ).toBe(false);
    expect(
      createResourceSchema.safeParse({ ...RESOURCE, tags: Array(31).fill('t') })
        .success
    ).toBe(false);
  });
});

describe('safeUrl (the XSS-relevant fields)', () => {
  it.each([
    'https://example.com/a.pdf',
    'http://example.com',
    '/recursos-gratuitos/x',
  ])('accepts %s', (url) => {
    expect(safeUrl.safeParse(url).success).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    '//evil.example.com',
    'evil.example.com',
    '',
  ])('refuses %s', (url) => {
    expect(safeUrl.safeParse(url).success).toBe(false);
  });

  it('applies to every URL field of a resource', () => {
    for (const field of ['downloadUrl', 'viewUrl', 'thumbnailUrl']) {
      expect(
        createResourceSchema.safeParse({
          ...RESOURCE,
          [field]: 'javascript:alert(1)',
        }).success
      ).toBe(false);
    }
  });
});

describe('updateResourceSchema', () => {
  it('accepts a partial update and refuses unknown keys', () => {
    expect(updateResourceSchema.parse({ title: 'Novo título' })).toEqual({
      title: 'Novo título',
    });
    expect(updateResourceSchema.safeParse({ rating: 5 }).success).toBe(false);
    expect(
      updateResourceSchema.safeParse({ viewUrl: 'javascript:x' }).success
    ).toBe(false);
  });
});

describe('rateResourceSchema', () => {
  it('accepts 1 to 5 with an optional comment kept as typed', () => {
    expect(
      rateResourceSchema.parse({ rating: 5, comment: `Ótima! "Recomendo"` })
    ).toEqual({
      rating: 5,
      comment: `Ótima! "Recomendo"`,
    });
  });

  it.each([0, 6, 2.5, '5', null])('refuses rating %p', (rating) => {
    expect(rateResourceSchema.safeParse({ rating }).success).toBe(false);
  });
});

describe('consent schemas', () => {
  const preferences = {
    dataProcessing: true,
    marketingCommunications: false,
    analyticsTracking: false,
    thirdPartySharing: false,
    cookiesEssential: true,
    cookiesAnalytics: false,
    cookiesFunctional: true,
    cookiesMarketing: false,
    profiling: false,
    automatedDecisionMaking: false,
  };

  it('records a complete set of boolean preferences', () => {
    expect(recordConsentSchema.parse({ preferences })).toEqual({ preferences });
  });

  it('refuses missing, non-boolean or extra preferences', () => {
    const { profiling: _drop, ...missing } = preferences;
    expect(
      recordConsentSchema.safeParse({ preferences: missing }).success
    ).toBe(false);
    expect(
      recordConsentSchema.safeParse({
        preferences: { ...preferences, profiling: 'yes' },
      }).success
    ).toBe(false);
    expect(
      recordConsentSchema.safeParse({
        preferences: { ...preferences, isAdmin: true },
      }).success
    ).toBe(false);
  });

  it('withdraws only known consent types; keeps the reason as typed', () => {
    expect(
      withdrawConsentSchema.parse({
        consentType: 'MARKETING_COMMUNICATIONS',
        reason: `Não quero mais e-mails -- obrigado`,
      })
    ).toEqual({
      consentType: 'MARKETING_COMMUNICATIONS',
      reason: 'Não quero mais e-mails -- obrigado',
    });
    expect(
      withdrawConsentSchema.safeParse({ consentType: 'EVERYTHING' }).success
    ).toBe(false);
    expect(
      withdrawConsentSchema.safeParse({
        consentType: 'MARKETING_COMMUNICATIONS',
        reason: 'x'.repeat(501),
      }).success
    ).toBe(false);
  });
});
