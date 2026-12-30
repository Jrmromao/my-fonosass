export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import {
  fail,
  failFrom,
  guardActivityChange,
  ok,
} from '@/lib/activities/adminRoute';
import {
  PLACEHOLDER_DESCRIPTION,
  placeholderTitle,
} from '@/lib/activities/batch';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { NextRequest } from 'next/server';

// "Separar páginas": the opposite of merge. Every page after the first becomes
// a pending activity again (docs/specs/envio-em-lote, R9).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const g = await guardActivityChange(request, params);
    if ('response' in g) return g.response;

    const created = await prisma.$transaction(async (tx) => {
      const activity = await tx.activity.findFirst({
        where: {
          id: g.id,
          status: 'PENDING_REVIEW',
          fromBatch: true,
          reviewedAt: null,
        },
        select: {
          files: {
            orderBy: [
              { position: 'asc' },
              { createdAt: 'asc' },
              { name: 'asc' },
            ],
            select: {
              id: true,
              name: true,
              createdAt: true,
              uploadedById: true,
            },
          },
        },
      });
      if (!activity || activity.files.length < 2) return null;

      for (const file of activity.files.slice(1)) {
        const single = await tx.activity.create({
          data: {
            name: placeholderTitle(file.name),
            description: PLACEHOLDER_DESCRIPTION,
            type: 'OTHER',
            status: 'PENDING_REVIEW',
            isPublic: false,
            fromBatch: true,
            createdById: file.uploadedById,
            // Back to where it was in the queue.
            createdAt: file.createdAt,
          },
          select: { id: true },
        });
        await tx.activityFile.update({
          where: { id: file.id },
          data: { activityId: single.id, position: 0 },
        });
      }
      return activity.files.length - 1;
    });
    if (created === null) {
      return fail(
        'Só dá para separar atividades do lote ainda pendentes.',
        409
      );
    }

    await recordAudit({
      action: AuditAction.ACTIVITY_UPDATE,
      actorType: 'ADMIN',
      actorId: g.adminId,
      targetType: 'Activity',
      targetId: g.id,
      metadata: { split: created },
      request,
    });
    return ok({ id: g.id, created });
  } catch (error) {
    return failFrom(error);
  }
}
