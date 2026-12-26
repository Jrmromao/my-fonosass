import { runAccountHistoryJob } from '@/lib/account/history';
import { apiError, apiOk } from '@/lib/api/response';
import { runClinicAccessJob } from '@/lib/clinics/lifecycle';
import { isClinicsEnabled } from '@/lib/features';
import { logger } from '@/lib/logger';
import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Daily job (docs/specs/clinicas, R4d, D4c): reminders, end-of-access
 * notices and expired invitations. Vercel Cron sends
 * `Authorization: Bearer $CRON_SECRET` (production only; on UAT run
 * scripts/run-clinic-cron.mjs).
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return apiError('Não autorizado.', 401, { noStore: true });
  }
  // Account history first: it also covers subscriptions without clinics.
  try {
    logger.info('account-history', 'History job done', {
      ...(await runAccountHistoryJob()),
    });
  } catch (error) {
    logger.error('account-history', 'History job failed', error);
  }
  if (!isClinicsEnabled()) {
    return apiOk({ skipped: true }, { noStore: true });
  }
  try {
    const result = await runClinicAccessJob();
    logger.info('clinics', 'Clinic access job done', { ...result });
    return apiOk(result, { noStore: true });
  } catch (error) {
    logger.error('clinics', 'Clinic access job failed', error);
    return apiError('Falha no job.', 500, { noStore: true });
  }
}
