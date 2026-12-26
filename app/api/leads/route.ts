import { apiError, apiOk } from '@/lib/api/response';
import { leadSchema } from '@/lib/leads/leadSchema';
import {
  createLeadToken,
  deletePendingLead,
  savePendingLead,
} from '@/lib/leads/leadStore';
import { logger } from '@/lib/logger';
import { rateLimiters } from '@/lib/security/rateLimiter';
import { NextRequest } from 'next/server';

/**
 * Captura de e-mail (Roleta dos Fonemas e landing) com double opt-in:
 * grava o pedido como pendente e envia o e-mail de confirmação. Só depois do
 * clique no link o e-mail entra na lista confirmada.
 */
export async function POST(request: NextRequest) {
  try {
    const limit = await rateLimiters.leadCapture.checkAsync(request);
    if (!limit.success) {
      return apiError('Muitas tentativas. Tente novamente mais tarde.', 429, {
        noStore: true,
      });
    }

    const parsed = leadSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return apiError('Confira os campos e tente novamente.', 400, {
        noStore: true,
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, source, phoneme, website } = parsed.data;

    // Bots fill the hidden field. Answer as if it worked so they learn nothing.
    if (website) {
      return apiOk(undefined, { status: 201, noStore: true });
    }

    const token = createLeadToken();
    await savePendingLead({
      token,
      email,
      source,
      phoneme: phoneme ?? null,
      createdAt: new Date().toISOString(),
    });

    const canSendEmail = Boolean(process.env.RESEND_API_KEY);
    const isProduction = process.env.VERCEL_ENV === 'production';

    if (canSendEmail) {
      try {
        // Never trust the Host header for links sent by e-mail (OWASP
        // 2026-12-25, L1).
        const origin = (
          process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
        ).replace(/\/+$/, '');
        // Lazy import: emailService builds a Resend client at module load.
        const { EmailService } = await import('@/services/emailService');
        await EmailService.sendLeadConfirmation({
          to: email,
          confirmUrl: `${origin}/api/leads/confirm?token=${token}`,
        });
      } catch (error) {
        await deletePendingLead(token).catch(() => undefined);
        throw error;
      }
    } else if (isProduction) {
      // Nunca confirmar em silêncio em produção sem conseguir enviar o e-mail.
      await deletePendingLead(token).catch(() => undefined);
      throw new Error('RESEND_API_KEY não configurada em produção');
    } else {
      // Preview/desenvolvimento sem chave: mantém o pendente para testar o
      // fluxo de confirmação; nenhum e-mail é enviado.
      logger.warn(
        'leads',
        'RESEND_API_KEY ausente: e-mail de confirmação não enviado (ambiente não-produção)'
      );
    }

    return apiOk(undefined, { status: 201, noStore: true });
  } catch (error) {
    // Never log the e-mail (LGPD): the error itself is enough to triage.
    logger.error('leads', 'Failed to start lead confirmation', error);
    return apiError(
      'Não foi possível enviar o e-mail de confirmação agora. Tente novamente.',
      500,
      { noStore: true }
    );
  }
}
