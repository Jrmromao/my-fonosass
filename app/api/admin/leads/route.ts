import { guardAdminActor } from '@/lib/activities/approval';
import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { getLeadsForDate, leadsToCsv } from '@/lib/leads/leadStore';
import { logger } from '@/lib/logger';
import { NextRequest, NextResponse } from 'next/server';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Exporta os e-mails capturados em um dia (admin). */
export async function GET(request: NextRequest) {
  const admin = await guardAdminActor();
  if ('response' in admin) return admin.response;

  try {
    const url = new URL(request.url);
    const dateParam = url.searchParams.get('date');
    const date = dateParam ?? new Date().toISOString().slice(0, 10);
    if (!DATE_PATTERN.test(date)) {
      return apiError('Data inválida.', 400, { noStore: true });
    }
    const format = url.searchParams.get('format') || 'json';

    // Reading the list exposes subscribers' e-mails: leave a trail.
    const audited = await recordAudit({
      action: AuditAction.LEADS_READ,
      actorType: 'ADMIN',
      actorId: admin.dbUserId,
      request,
      metadata: { format, dated: Boolean(dateParam) },
    });
    if (!audited) {
      return apiError('Auditoria indisponível. Tente novamente.', 503, {
        noStore: true,
      });
    }

    const leads = await getLeadsForDate(date);

    if (format === 'csv') {
      return new NextResponse(leadsToCsv(leads), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="leads-${date}.csv"`,
          'Cache-Control': 'private, no-store',
        },
      });
    }

    return apiOk({ date, leads, total: leads.length }, { noStore: true });
  } catch (error) {
    logger.error('admin-leads', 'Error fetching leads', error);
    return apiError('Não foi possível carregar os e-mails agora.', 500, {
      noStore: true,
    });
  }
}
