import { z } from 'zod';
import { KIT_LIMITS } from './limits';

/**
 * Body of POST /api/admin/kits and PUT /api/admin/kits/[id] (R1). A draft may
 * be unfinished; the minimums apply when it is published.
 */
export const kitInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .max(KIT_LIMITS.title.max, 'O título está longo demais.'),
    tip: z
      .string()
      .trim()
      .max(KIT_LIMITS.tip.max, 'O texto está longo demais.'),
    ageRange: z
      .string()
      .trim()
      .max(KIT_LIMITS.ageRange, 'A faixa de idade está longa demais.')
      .optional()
      .transform((v) => v || null),
    activityIds: z
      .array(z.string().min(1).max(64))
      .max(KIT_LIMITS.items.max, 'Escolha no máximo 8 atividades.')
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Há atividades repetidas.',
      }),
    published: z.boolean().default(false),
  })
  .strict()
  .superRefine((kit, ctx) => {
    if (!kit.published) return;
    const need = (ok: boolean, path: string, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    need(
      kit.title.length >= KIT_LIMITS.title.min,
      'title',
      'Informe o título do kit.'
    );
    need(
      kit.tip.length >= KIT_LIMITS.tip.min,
      'tip',
      'Conte como você usa este kit.'
    );
    need(
      kit.activityIds.length >= KIT_LIMITS.items.min,
      'activityIds',
      'Escolha pelo menos 2 atividades.'
    );
  });

export type KitInput = z.infer<typeof kitInputSchema>;

export const kitSlugSchema = z
  .string()
  .min(1)
  .max(90)
  .regex(/^[a-z0-9-]+$/);
