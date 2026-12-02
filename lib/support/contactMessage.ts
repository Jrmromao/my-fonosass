import { z } from 'zod';

export const CONTACT_SUBJECTS = [
  'DUVIDA',
  'ASSINATURA',
  'PROBLEMA',
  'SUGESTAO',
  'PARCERIA',
  'OUTRO',
] as const;
export type ContactSubject = (typeof CONTACT_SUBJECTS)[number];

export const CONTACT_SUBJECT_LABELS: Record<ContactSubject, string> = {
  DUVIDA: 'Dúvida sobre a plataforma',
  ASSINATURA: 'Assinatura e pagamento',
  PROBLEMA: 'Algo não está funcionando',
  SUGESTAO: 'Sugestão',
  PARCERIA: 'Parcerias e imprensa',
  OUTRO: 'Outro assunto',
};

export const CONTACT_MESSAGE_MIN = 10;
export const CONTACT_MESSAGE_MAX = 2000;

export const contactMessageSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'Informe o seu nome.')
    .max(100, 'O nome pode ter no máximo 100 caracteres.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'O e-mail é longo demais.')
    .pipe(z.email('Informe um e-mail válido.')),
  assunto: z.enum(CONTACT_SUBJECTS, { error: 'Escolha um assunto.' }),
  mensagem: z
    .string()
    .trim()
    .min(
      CONTACT_MESSAGE_MIN,
      `Escreva pelo menos ${CONTACT_MESSAGE_MIN} caracteres.`
    )
    .max(
      CONTACT_MESSAGE_MAX,
      `A mensagem pode ter no máximo ${CONTACT_MESSAGE_MAX} caracteres.`
    ),
  /** Honeypot: hidden from people, filled in by bots. Must stay empty. */
  website: z.string().max(200).optional(),
});

export type ContactMessageInput = z.infer<typeof contactMessageSchema>;
