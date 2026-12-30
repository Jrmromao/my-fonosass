export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import {
  fail,
  failFrom,
  guardActivityChange,
  ok,
} from '@/lib/activities/adminRoute';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { refreshPublicCatalogPages } from '@/lib/cache/publicPages';
import { NextRequest } from 'next/server';

const UNDO_WINDOW_MS = 10 * 60 * 1000;

// "Desfazer" right after publishing in the batch review: back to the queue.
// Only the admin who approved, and only for a few minutes.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const g = await guardActivityChange(request, params);
    if ('response' in g) return g.response;

    const undone = await prisma.activity.updateMany({
      where: {
        id: g.id,
        fromBatch: true,
        status: 'PUBLISHED',
        reviewedById: g.adminId,
        reviewedAt: { gte: new Date(Date.now() - UNDO_WINDOW_MS) },
      },
      data: {
        status: 'PENDING_REVIEW',
        isPublic: false,
        reviewedById: null,
        reviewedAt: null,
      },
    });
    if (undone.count !== 1) {
      return fail(
        'Não dá mais para desfazer. Oculte a atividade em Atividades.',
        409
      );
    }
    await recordAudit({
      action: AuditAction.ACTIVITY_UPDATE,
      actorType: 'ADMIN',
      actorId: g.adminId,
      targetType: 'Activity',
      targetId: g.id,
      metadata: { undo: 'approval' },
      request,
    });
    refreshPublicCatalogPages();
    return ok({ id: g.id });
  } catch (error) {
    return failFrom(error);
  }
}
