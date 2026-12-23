export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import {
  fail,
  failFrom,
  guardActivityChange,
  ok,
} from '@/lib/activities/adminRoute';
import {
  assertTransition,
  type ActivityStatus,
} from '@/lib/activities/approval';
import { deleteActivityPages } from '@/lib/activities/pages';
import { MAX_ACTIVITY_PAGES } from '@/lib/activities/uploadLimits';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { refreshPublicCatalogPages } from '@/lib/cache/publicPages';
import { NextRequest } from 'next/server';
import { z } from 'zod';

// Finish a page edit (after the new pages were uploaded through ../pages):
// remove the pages marked for removal and, for a published activity, either
// keep it live ("Publicar agora") or send it back to review.
//
// Also used to undo a failed edit: the client removes the pages it had just
// uploaded, with sendToReview unset so the status is left alone.

const bodySchema = z.object({
  removeFileIds: z
    .array(z.string().min(1).max(64))
    .max(MAX_ACTIVITY_PAGES * 2)
    .default([]),
  addedCount: z.number().int().min(0).max(MAX_ACTIVITY_PAGES).default(0),
  sendToReview: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const g = await guardActivityChange(request, params);
    if ('response' in g) return g.response;

    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail('Dados inválidos.', 400);
    const { removeFileIds, addedCount, sendToReview } = body.data;

    const activity = await prisma.activity.findUnique({
      where: { id: g.id },
      select: { id: true, status: true },
    });
    if (!activity) return fail('Atividade não encontrada.', 404);
    const status = activity.status as ActivityStatus;
    if (status === 'ARCHIVED') {
      return fail('Restaure a atividade antes de editar as páginas.', 409);
    }

    const [total, removable] = await Promise.all([
      prisma.activityFile.count({ where: { activityId: g.id } }),
      prisma.activityFile.count({
        where: { activityId: g.id, id: { in: removeFileIds } },
      }),
    ]);
    const remaining = total - removable;
    if (remaining > MAX_ACTIVITY_PAGES) {
      return fail(
        `Cada atividade pode ter até ${MAX_ACTIVITY_PAGES} páginas.`,
        409
      );
    }
    const staysLive = status === 'PUBLISHED' && sendToReview !== true;
    if (staysLive && remaining < 1) {
      return fail(
        'Uma atividade publicada precisa de pelo menos uma página.',
        409
      );
    }
    if (sendToReview) assertTransition(status, 'PENDING_REVIEW');

    const removed = await deleteActivityPages(g.id, removeFileIds);

    if (sendToReview && status !== 'PENDING_REVIEW') {
      // Out of the library until it is approved again.
      await prisma.activity.update({
        where: { id: g.id },
        data: { status: 'PENDING_REVIEW', isPublic: false },
      });
    }

    if (removed > 0 || addedCount > 0) {
      await recordAudit({
        action: AuditAction.ACTIVITY_UPDATE,
        actorType: 'ADMIN',
        actorId: g.adminId,
        targetType: 'Activity',
        targetId: g.id,
        metadata: {
          fields: 'pages',
          pagesAdded: addedCount,
          pagesRemoved: removed,
          sentToReview: sendToReview === true,
        },
        request,
      });
    }
    if (status === 'PUBLISHED') refreshPublicCatalogPages();

    return ok({
      pages: remaining,
      status: sendToReview ? 'PENDING_REVIEW' : status,
    });
  } catch (error) {
    return failFrom(error);
  }
}
