import { z } from 'zod';

export const KIT_LIMITS = {
  title: { min: 3, max: 80 },
  tip: { min: 10, max: 600 },
  ageRange: 40,
  items: { min: 2, max: 8 },
} as const;

/** Body of POST /api/admin/kits and PUT /api/admin/kits/[id] (R1). */
export const kitInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(KIT_LIMITS.title.min, 'Informe o título do kit.')
      .max(KIT_LIMITS.title.max, 'O título está longo demais.'),
    tip: z
      .string()
      .trim()
      .min(KIT_LIMITS.tip.min, 'Conte como você usa este kit.')
      .max(KIT_LIMITS.tip.max, 'O texto está longo demais.'),
    ageRange: z
      .string()
      .trim()
      .max(KIT_LIMITS.ageRange, 'A faixa de idade está longa demais.')
      .optional()
      .transform((v) => v || null),
    activityIds: z
      .array(z.string().min(1).max(64))
      .min(KIT_LIMITS.items.min, 'Escolha pelo menos 2 atividades.')
      .max(KIT_LIMITS.items.max, 'Escolha no máximo 8 atividades.')
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Há atividades repetidas.',
      }),
    published: z.boolean().default(false),
  })
  .strict();

export type KitInput = z.infer<typeof kitInputSchema>;

export const kitSlugSchema = z
  .string()
  .min(1)
  .max(90)
  .regex(/^[a-z0-9-]+$/);
