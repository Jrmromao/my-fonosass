import { ConsentType } from '@prisma/client';
import { z } from 'zod';

// Request bodies of the consent API routes. LGPD records: the reason is
// stored as the user wrote it (no character stripping), bounded in length.

export const consentPreferencesSchema = z
  .object({
    dataProcessing: z.boolean(),
    marketingCommunications: z.boolean(),
    analyticsTracking: z.boolean(),
    thirdPartySharing: z.boolean(),
    cookiesEssential: z.boolean(),
    cookiesAnalytics: z.boolean(),
    cookiesFunctional: z.boolean(),
    cookiesMarketing: z.boolean(),
    profiling: z.boolean(),
    automatedDecisionMaking: z.boolean(),
  })
  .strict();

export const recordConsentSchema = z
  .object({ preferences: consentPreferencesSchema })
  .strict();

export const withdrawConsentSchema = z
  .object({
    // PUBLIC_PROFILE is withdrawn by unpublishing the profile in
    // /painel/perfil-publico (which also takes the page down), not here.
    consentType: z.enum(ConsentType).exclude(['PUBLIC_PROFILE']),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();
