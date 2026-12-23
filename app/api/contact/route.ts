import { apiError, apiOk } from '@/lib/api/response';
import { COMPANY } from '@/lib/legal/company';
import { logger } from '@/lib/logger';
import { rateLimiters } from '@/lib/security/rateLimiter';
import {
  CONTACT_SUBJECT_LABELS,
  contactMessageSchema,
} from '@/lib/support/contactMessage';
import { NextRequest } from 'next/server';

/** Public contact form: emails the message to support. */
export async function POST(request: NextRequest) {
  try {
    const limit = await rateLimiters.userCreation.checkAsync(request);
    if (!limit.success) {
      return apiError('Muitas tentativas. Tente novamente mais tarde.', 429, {
        noStore: true,
      });
    }

    const parsed = contactMessageSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return apiError('Confira os campos e tente novamente.', 400, {
        noStore: true,
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    // Bots fill the hidden field. Answer as if it worked so they learn nothing.
    if (parsed.data.website) {
      return apiOk(undefined, { status: 201, noStore: true });
    }

    // Lazy import: emailService builds a Resend client at module load.
    const { EmailService } = await import('@/services/emailService');
    await EmailService.sendContactMessage({
      supportEmail: COMPANY.contactEmail,
      senderName: parsed.data.nome,
      senderEmail: parsed.data.email,
      subjectLabel: CONTACT_SUBJECT_LABELS[parsed.data.assunto],
      message: parsed.data.mensagem,
    });

    return apiOk(undefined, { status: 201, noStore: true });
  } catch (error) {
    // No sender data in the log (LGPD): the error itself is enough to triage.
    logger.error('contact', 'Failed to send contact message', error);
    return apiError(
      `Não foi possível enviar. Tente novamente ou escreva para ${COMPANY.contactEmail}.`,
      500,
      { noStore: true }
    );
  }
}
