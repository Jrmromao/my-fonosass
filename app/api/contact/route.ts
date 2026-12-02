import { COMPANY } from '@/lib/legal/company';
import { rateLimiters } from '@/lib/security/rateLimiter';
import {
  CONTACT_SUBJECT_LABELS,
  contactMessageSchema,
} from '@/lib/support/contactMessage';
import { NextRequest, NextResponse } from 'next/server';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/** Public contact form: emails the message to support. */
export async function POST(request: NextRequest) {
  try {
    const limit = await rateLimiters.userCreation.checkAsync(request);
    if (!limit.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Muitas tentativas. Tente novamente mais tarde.',
        },
        { status: 429, headers: NO_STORE }
      );
    }

    const parsed = contactMessageSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Confira os campos e tente novamente.',
          fields: parsed.error.flatten().fieldErrors,
        },
        { status: 400, headers: NO_STORE }
      );
    }

    // Bots fill the hidden field. Answer as if it worked so they learn nothing.
    if (parsed.data.website) {
      return NextResponse.json(
        { success: true },
        { status: 201, headers: NO_STORE }
      );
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

    return NextResponse.json(
      { success: true },
      { status: 201, headers: NO_STORE }
    );
  } catch (error) {
    console.error('Error sending contact message:', error);
    return NextResponse.json(
      {
        success: false,
        error: `Não foi possível enviar. Tente novamente ou escreva para ${COMPANY.contactEmail}.`,
      },
      { status: 500, headers: NO_STORE }
    );
  }
}
