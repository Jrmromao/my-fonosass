import { z } from 'zod';

export const LEAD_SOURCES = ['roleta', 'roleta-result', 'landing'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const leadSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, 'O e-mail é longo demais.')
      .pipe(z.email('Informe um e-mail válido.')),
    source: z.enum(LEAD_SOURCES, { error: 'Origem inválida.' }),
    phoneme: z
      .string()
      .trim()
      .max(20, 'Fonema inválido.')
      .regex(/^[a-z-]+$/, 'Fonema inválido.')
      .optional(),
    /** Honeypot: hidden from people, filled in by bots. Must stay empty. */
    website: z.string().max(200).optional(),
  })
  .strict();

export type LeadInput = z.infer<typeof leadSchema>;
