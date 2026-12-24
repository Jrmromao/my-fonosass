import 'server-only';
import { findCityByCode } from '@/lib/geo/municipios';
import { UF_CODES } from '@/lib/geo/ufs';
import { z } from 'zod';
import { normalizeCrfa } from './crfa';
import { handleProblem, normalizeHandle } from './handle';
import { normalizeInstagram, normalizeWebsite } from './social';
import {
  AGE_GROUP_VALUES,
  MODALITY_VALUES,
  PROFILE_LIMITS,
  SPECIALTY_VALUES,
} from './options';
import { normalizeWhatsapp } from './whatsapp';

/** "" and whitespace-only become undefined, so optional fields can be cleared. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((v) => (v ? v : undefined));

const uniqueList = <T extends [string, ...string[]]>(
  values: T,
  { min, max, label }: { min: number; max: number; label: string }
) =>
  z
    .array(z.enum(values))
    .min(
      min,
      `Escolha pelo menos ${min === 1 ? 'uma opção' : `${min} opções`} em ${label}.`
    )
    .max(max, `Escolha no máximo ${max} opções em ${label}.`)
    .transform((list) => [...new Set(list)]);

/**
 * Body of PUT /api/painel/perfil-publico (R1). Text is kept as typed (only
 * trimmed); CRFa and WhatsApp are normalized; the city must exist in the UF.
 */
export const publicProfileInputSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(PROFILE_LIMITS.displayName.min, 'Informe o nome de exibição.')
      .max(
        PROFILE_LIMITS.displayName.max,
        `O nome pode ter até ${PROFILE_LIMITS.displayName.max} caracteres.`
      ),
    username: z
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
    crfa: z
      .string()
      .max(30)
      .transform((value, ctx) => {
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
    uf: z.enum(UF_CODES, { error: 'Escolha o estado.' }),
    cityIbgeCode: z.number().int().positive(),
    neighborhood: optionalText(
      PROFILE_LIMITS.neighborhood,
      `O bairro pode ter até ${PROFILE_LIMITS.neighborhood} caracteres.`
    ),
    specialties: uniqueList(SPECIALTY_VALUES, {
      min: 1,
      max: PROFILE_LIMITS.specialties,
      label: 'especialidades',
    }),
    ageGroups: uniqueList(AGE_GROUP_VALUES, {
      min: 1,
      max: AGE_GROUP_VALUES.length,
      label: 'faixas etárias',
    }),
    modalities: uniqueList(MODALITY_VALUES, {
      min: 1,
      max: MODALITY_VALUES.length,
      label: 'formas de atendimento',
    }),
    bio: optionalText(
      PROFILE_LIMITS.bio,
      `A apresentação pode ter até ${PROFILE_LIMITS.bio} caracteres.`
    ),
    whatsapp: z
      .string()
      .max(30)
      .transform((value, ctx) => {
        const normalized = normalizeWhatsapp(value);
        if (!normalized) {
          ctx.addIssue({
            code: 'custom',
            message:
              'Informe um WhatsApp válido com DDD, por exemplo (48) 99999-9999.',
          });
          return z.NEVER;
        }
        return normalized;
      }),
    instagram: z
      .string()
      .max(120)
      .optional()
      .transform((value, ctx) => {
        if (!value?.trim()) return undefined;
        const handle = normalizeInstagram(value);
        if (!handle) {
          ctx.addIssue({
            code: 'custom',
            message: 'Informe o usuário do Instagram, por exemplo @seu.perfil.',
          });
          return z.NEVER;
        }
        return handle;
      }),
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
    includeFamilyPage: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!findCityByCode(data.uf, data.cityIbgeCode)) {
      ctx.addIssue({
        code: 'custom',
        path: ['cityIbgeCode'],
        message: 'Escolha uma cidade do estado selecionado.',
      });
    }
  });

export type PublicProfileInput = z.output<typeof publicProfileInputSchema>;

/** Body of POST /api/painel/perfil-publico/publicar (R2). */
export const publishSchema = z
  .object({
    consent: z.literal(true, {
      error: 'Confirme que concorda em deixar os dados do perfil públicos.',
    }),
  })
  .strict();

/** Body of POST /api/admin/perfil-publico/[id]/moderar (R9). */
export const moderateSchema = z.object({ blocked: z.boolean() }).strict();

/** Query of the city pages (R5). */
export const cityFiltersSchema = z.object({
  especialidade: z.enum(SPECIALTY_VALUES).optional().catch(undefined),
  modalidade: z.enum(MODALITY_VALUES).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(500).catch(1),
});
