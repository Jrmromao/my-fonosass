import 'server-only';
import { findCityByCode } from '@/lib/geo/municipios';
import { UF_CODES } from '@/lib/geo/ufs';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import {
  normalizeInstagram,
  normalizeWebsite,
} from '@/lib/public-profile/social';
import { normalizeWhatsapp } from '@/lib/public-profile/whatsapp';
import { z } from 'zod';
import { normalizeCep } from './address';
import { normalizeCnpj } from './cnpj';
import { CLINIC_LIMITS, INVITE_LIMITS } from './options';
import { CLINIC_AMENITY_IDS, MAX_CLINIC_PHOTOS, STORY_MAX } from './amenities';
import {
  CLINIC_AGE_GROUP_IDS,
  CLINIC_SERVICE_IDS,
  MAX_CLINIC_SERVICES,
} from './services';
import { normalizeCrfa } from '@/lib/public-profile/crfa';
import { CLINIC_THEMES } from './themes';

const requiredText = (max: number, empty: string, label: string) =>
  z
    .string()
    .trim()
    .min(1, empty)
    .max(max, `${label} pode ter até ${max} caracteres.`);

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} pode ter até ${max} caracteres.`)
    .optional()
    .transform((v) => (v ? v : undefined));

const normalized = (
  max: number,
  fn: (v: string) => string | null,
  message: string
) =>
  z
    .string()
    .max(max)
    .transform((value, ctx) => {
      const result = fn(value);
      if (!result) {
        ctx.addIssue({ code: 'custom', message });
        return z.NEVER;
      }
      return result;
    });

const optionalNormalized = (
  max: number,
  fn: (v: string) => string | null,
  message: string
) =>
  z
    .string()
    .max(max)
    .optional()
    .transform((value, ctx) => {
      if (!value?.trim()) return undefined;
      const result = fn(value);
      if (!result) {
        ctx.addIssue({ code: 'custom', message });
        return z.NEVER;
      }
      return result;
    });

/** Landline or mobile, digits only with DDD (10 or 11 digits). */
function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  return /^[1-9]{2}\d{8,9}$/.test(digits) ? digits : null;
}

/** Body of PUT /api/painel/clinica (R1). Text kept as typed, only trimmed. */
export const clinicInputSchema = z
  .object({
    name: requiredText(
      CLINIC_LIMITS.name,
      'Informe o nome da clínica.',
      'O nome'
    ),
    handle: z
      .string()
      .max(40)
      .transform((value, ctx) => {
        const handle = normalizeHandle(value);
        const problem = handleProblem(handle);
        if (problem) {
          ctx.addIssue({ code: 'custom', message: problem });
          return z.NEVER;
        }
        return handle;
      }),
    cnpj: normalized(
      30,
      normalizeCnpj,
      'Informe um CNPJ válido, por exemplo 12.345.678/0001-95.'
    ),
    showCnpj: z.boolean().default(false),
    cep: normalized(
      12,
      normalizeCep,
      'Informe um CEP válido, por exemplo 89700-000.'
    ),
    street: requiredText(CLINIC_LIMITS.street, 'Informe a rua.', 'A rua'),
    number: requiredText(
      CLINIC_LIMITS.number,
      'Informe o número (ou s/n).',
      'O número'
    ),
    complement: optionalText(CLINIC_LIMITS.complement, 'O complemento'),
    neighborhood: requiredText(
      CLINIC_LIMITS.neighborhood,
      'Informe o bairro.',
      'O bairro'
    ),
    uf: z.enum(UF_CODES, { error: 'Escolha o estado.' }),
    cityIbgeCode: z.number().int().positive(),
    whatsapp: normalized(
      30,
      normalizeWhatsapp,
      'Informe um WhatsApp válido com DDD, por exemplo (49) 99999-9999.'
    ),
    phone: optionalNormalized(
      30,
      normalizePhone,
      'Informe um telefone válido com DDD, por exemplo (49) 3442-0000.'
    ),
    hours: optionalText(CLINIC_LIMITS.hours, 'O horário'),
    instagram: optionalNormalized(
      120,
      normalizeInstagram,
      'Informe o usuário do Instagram, por exemplo @sua.clinica.'
    ),
    website: z
      .string()
      .max(300)
      .optional()
      .transform((value, ctx) => {
        if (!value?.trim()) return undefined;
        const result = normalizeWebsite(value);
        if ('error' in result) {
          ctx.addIssue({ code: 'custom', message: result.error });
          return z.NEVER;
        }
        return result.url;
      }),
    bio: z
      .string()
      .trim()
      .max(
        CLINIC_LIMITS.bio,
        `A apresentação pode ter até ${CLINIC_LIMITS.bio} caracteres. Use "Nossa história" para o texto longo.`
      )
      .optional()
      .transform((v) => (v ? v : undefined)),
    // Appearance (docs/specs/clinica-site). Defaults keep older clients valid.
    theme: z
      .enum(CLINIC_THEMES, { error: 'Escolha um tema da lista.' })
      .default('PADRAO'),
    services: z
      .array(z.enum(CLINIC_SERVICE_IDS, { error: 'Atendimento inválido.' }))
      .max(
        MAX_CLINIC_SERVICES,
        `Escolha no máximo ${MAX_CLINIC_SERVICES} atendimentos.`
      )
      .refine((list) => new Set(list).size === list.length, {
        message: 'Há atendimentos repetidos.',
      })
      .default([]),
    // Who the clinic serves (hero and Atendimentos).
    ageGroups: z
      .array(z.enum(CLINIC_AGE_GROUP_IDS, { error: 'Faixa etária inválida.' }))
      .refine((list) => new Set(list).size === list.length, {
        message: 'Há faixas etárias repetidas.',
      })
      .default([]),
    // "Sobre" tab (docs/specs/clinica-site, R6).
    story: optionalText(STORY_MAX, 'A história'),
    foundedYear: z
      .number({ error: 'Informe o ano com 4 dígitos.' })
      .int('Informe o ano com 4 dígitos.')
      .min(1900, 'Informe um ano a partir de 1900.')
      .max(new Date().getFullYear(), 'O ano não pode estar no futuro.')
      .nullable()
      .optional()
      .transform((v) => v ?? undefined),
    techLeadName: optionalText(CLINIC_LIMITS.name, 'O nome'),
    // Publishing a third person's name and CRFa needs her authorisation.
    techLeadAuthorized: z.boolean().default(false),
    techLeadCrfa: z
      .string()
      .max(30)
      .optional()
      .transform((value, ctx) => {
        if (!value?.trim()) return undefined;
        const normalized = normalizeCrfa(value);
        if (!normalized) {
          ctx.addIssue({
            code: 'custom',
            message:
              'Informe o CRFa no formato região-número, por exemplo 3-11387.',
          });
          return z.NEVER;
        }
        return normalized;
      }),
    amenities: z
      .array(z.enum(CLINIC_AMENITY_IDS, { error: 'Item inválido.' }))
      .refine((list) => new Set(list).size === list.length, {
        message: 'Há itens repetidos.',
      })
      .default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.techLeadName && data.techLeadCrfa && !data.techLeadAuthorized) {
      ctx.addIssue({
        code: 'custom',
        path: ['techLeadAuthorized'],
        message:
          'Confirme que a responsável técnica autorizou a publicação do nome e do CRFa.',
      });
    }
    // Technical lead: name and CRFa together, or neither.
    if (!!data.techLeadName !== !!data.techLeadCrfa) {
      ctx.addIssue({
        code: 'custom',
        path: [data.techLeadName ? 'techLeadCrfa' : 'techLeadName'],
        message: 'Informe o nome e o CRFa da responsável técnica.',
      });
    }
    if (!findCityByCode(data.uf, data.cityIbgeCode)) {
      ctx.addIssue({
        code: 'custom',
        path: ['cityIbgeCode'],
        message: 'Escolha uma cidade do estado selecionado.',
      });
    }
  });

export type ClinicInput = z.output<typeof clinicInputSchema>;

/** POST /api/painel/clinica/enviar (R2). */
export const submitClinicSchema = z
  .object({
    consent: z.literal(true, {
      error: 'Confirme que os dados são verdadeiros e podem ficar públicos.',
    }),
  })
  .strict();

export const billingSchema = z.enum(['CLINIC', 'SELF'], {
  error: 'Escolha quem paga o acesso.',
});

/** POST /api/painel/clinica/convites (R3, R4c). */
export const inviteSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(INVITE_LIMITS.emailMax)
      .pipe(z.email({ error: 'Informe um e-mail válido.' })),
    billing: billingSchema.default('CLINIC'),
  })
  .strict();

/** PATCH /api/painel/clinica/equipe/[memberId] (R4c). */
export const changeBillingSchema = z
  .object({ billing: billingSchema })
  .strict();

/** POST /api/painel/convites-clinica/[id]/aceitar (R4c). */
export const acceptInviteSchema = z
  .object({
    confirmOwnCancel: z.literal(true).optional(),
    /** Join keeping her own subscription ("Só vincular"). */
    keepOwn: z.literal(true).optional(),
  })
  .strict()
  .refine((b) => !(b.confirmOwnCancel && b.keepOwn), {
    message: 'Escolha uma opção só.',
  });

/** POST /api/painel/clinicas/[id]/continuar (R4d). */
export const continueSchema = z
  .object({ choice: z.literal('FREE_ACCOUNT') })
  .strict();

/** POST /api/admin/clinicas/[id]/vagas (R4a). */
export const seatLimitSchema = z
  .object({ seatLimit: z.number().int().min(1).max(100) })
  .strict();

/** POST /api/admin/clinicas/[id]/moderar (R2, R11). */
export const moderateClinicSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve') }).strict(),
  z
    .object({
      action: z.literal('reject'),
      reason: z
        .string()
        .trim()
        .min(1, 'Informe o motivo.')
        .max(CLINIC_LIMITS.rejectionReason),
    })
    .strict(),
  z.object({ action: z.literal('suspend') }).strict(),
  z.object({ action: z.literal('unsuspend') }).strict(),
  z.object({ action: z.literal('reviewed') }).strict(),
]);

export type ModerateClinicInput = z.output<typeof moderateClinicSchema>;

export const idSchema = z.string().min(1).max(64);

/** PUT /api/painel/clinica/fotos: every current photo id, in the new order. */
export const photoOrderSchema = z
  .object({
    order: z
      .array(z.string().regex(/^[0-9a-f-]{36}$/))
      .min(1)
      .max(MAX_CLINIC_PHOTOS)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .strict();

/** PATCH /api/painel/clinica/equipe/[memberId]/papel (clinica-papeis, R1). */
export const memberRoleSchema = z
  .object({ role: z.enum(['ADMIN', 'PROFESSIONAL']) })
  .strict();
