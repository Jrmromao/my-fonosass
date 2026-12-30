export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import {
  fail,
  failFrom,
  guardActivityChange,
  ok,
} from '@/lib/activities/adminRoute';
import { MAX_ACTIVITY_PAGES } from '@/lib/activities/uploadLimits';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { NextRequest } from 'next/server';
import { z } from 'zod';

// The order of the pages of a pending activity: library cover, viewer
// and the downloaded PDF all follow it (docs/specs/envio-em-lote, R8).
const bodySchema = z
  .object({
    ids: z.array(z.string().min(1).max(64)).min(2).max(MAX_ACTIVITY_PAGES),
  })
  .strict()
  .refine((v) => new Set(v.ids).size === v.ids.length);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const g = await guardActivityChange(request, params);
    if ('response' in g) return g.response;

    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail('Dados inválidos.', 400);
    const { ids } = body.data;

    const saved = await prisma.$transaction(async (tx) => {
      const activity = await tx.activity.findFirst({
        where: { id: g.id, status: 'PENDING_REVIEW' },
        select: { files: { select: { id: true } } },
      });
      // Exactly its own pages, each once.
      if (
        !activity ||
        activity.files.length !== ids.length ||
        !activity.files.every((f) => ids.includes(f.id))
      ) {
        return false;
      }
      // Takes the activity's row lock first, so two quick drags wait for each
      // other instead of deadlocking on the pages.
      await tx.activity.update({
        where: { id: g.id },
        data: { updatedAt: new Date() },
        select: { id: true },
      });
      for (const [position, id] of ids.entries()) {
        await tx.activityFile.update({ where: { id }, data: { position } });
      }
      return true;
    });
    if (!saved) {
      return fail('As páginas mudaram. Recarregue e tente de novo.', 409);
    }

    await recordAudit({
      action: AuditAction.ACTIVITY_UPDATE,
      actorType: 'ADMIN',
      actorId: g.adminId,
      targetType: 'Activity',
      targetId: g.id,
      metadata: { fields: 'pageOrder' },
      request,
    });
    return ok({ id: g.id });
  } catch (error) {
    return failFrom(error);
  }
}
