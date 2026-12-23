import { apiError, apiOk } from '@/lib/api/response';
import { leadSchema } from '@/lib/leads/leadSchema';
import { saveLead } from '@/lib/leads/leadStore';
import { logger } from '@/lib/logger';
import { rateLimiters } from '@/lib/security/rateLimiter';
import { NextRequest } from 'next/server';

/** Captura de e-mail (Roleta dos Fonemas e landing). */
export async function POST(request: NextRequest) {
  try {
    const limit = await rateLimiters.userCreation.checkAsync(request);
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

    await saveLead({ email, source, phoneme });

    return apiOk(undefined, { status: 201, noStore: true });
  } catch (error) {
    // Never log the e-mail (LGPD): the error itself is enough to triage.
    logger.error('leads', 'Failed to save lead', error);
    return apiError(
      'Não foi possível salvar seu e-mail agora. Tente novamente.',
      500,
      { noStore: true }
    );
  }
}
