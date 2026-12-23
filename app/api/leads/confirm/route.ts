import {
  confirmLead,
  deletePendingLead,
  getPendingLead,
  isPendingLeadExpired,
  LEAD_TOKEN_PATTERN,
} from '@/lib/leads/leadStore';
import { logger } from '@/lib/logger';
import { NextRequest, NextResponse } from 'next/server';

function redirectToStatus(request: NextRequest, status: string) {
  return NextResponse.redirect(
    new URL(`/leads/confirmacao?status=${status}`, request.url),
    303
  );
}

/** Link do e-mail de confirmação (double opt-in). */
export async function GET(request: NextRequest) {
  const token = new URL(request.url).searchParams.get('token') ?? '';

  if (!LEAD_TOKEN_PATTERN.test(token)) {
    return redirectToStatus(request, 'invalido');
  }

  try {
    const pending = await getPendingLead(token);
    if (!pending) {
      return redirectToStatus(request, 'invalido');
    }

    if (isPendingLeadExpired(pending)) {
      await deletePendingLead(token);
      return redirectToStatus(request, 'expirado');
    }

    await confirmLead(pending);
    return redirectToStatus(request, 'ok');
  } catch (error) {
    logger.error('leads-confirm', 'Failed to confirm lead', error);
    return redirectToStatus(request, 'erro');
  }
}
