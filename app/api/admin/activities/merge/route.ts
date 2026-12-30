export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import { fail, failFrom, ok } from '@/lib/activities/adminRoute';
import { requireAdmin } from '@/lib/activities/approval';
import { MAX_ACTIVITY_PAGES } from '@/lib/activities/uploadLimits';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { NextRequest } from 'next/server';
import { z } from 'zod';

// Join pending batch activities: the pages move to the first one, in the
// order given, and the others are deleted (docs/specs/envio-em-lote, R9).
// Only rows change; the stored files stay where they are.

const bodySchema = z
  .object({
    ids: z.array(z.string().min(1).max(64)).min(2).max(MAX_ACTIVITY_PAGES),
  })
  .strict()
  .refine((v) => new Set(v.ids).size === v.ids.length);

export async function POST(request: NextRequest) {
  try {
    const security = await SecurityMiddleware.apply(request, {
      requireAuth: true,
      requireCSRF: true,
      rateLimitType: 'adminContent',
      validateInput: false,
    });
    if (!security.success) return security.response!;
    const { dbUserId } = await requireAdmin();

    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail('Escolha de 2 a 10 atividades.', 400);
    const [target, ...others] = body.data.ids;

    const problem = await prisma.$transaction(async (tx) => {
      const found = await tx.activity.findMany({
        where: {
          id: { in: body.data.ids },
          status: 'PENDING_REVIEW',
          fromBatch: true,
          // Never published: nothing else points to it yet.
          reviewedAt: null,
        },
        select: {
          id: true,
          files: {
            orderBy: [
              { position: 'asc' },
              { createdAt: 'asc' },
              { name: 'asc' },
            ],
            select: { id: true },
          },
        },
      });
      if (found.length !== body.data.ids.length) {
        return 'Só dá para juntar atividades do envio em lote ainda pendentes.';
      }
      const pages = body.data.ids.flatMap(
        (id) => found.find((a) => a.id === id)!.files
      );
      if (pages.length > MAX_ACTIVITY_PAGES) {
        return `Cada atividade pode ter até ${MAX_ACTIVITY_PAGES} páginas (ficariam ${pages.length}).`;
      }
      for (const [position, page] of pages.entries()) {
        await tx.activityFile.update({
          where: { id: page.id },
          data: { activityId: target, position },
        });
      }
      await tx.activity.deleteMany({ where: { id: { in: others } } });
      return null;
    });
    if (problem) return fail(problem, 409);

    await recordAudit({
      action: AuditAction.ACTIVITY_UPDATE,
      actorType: 'ADMIN',
      actorId: dbUserId,
      targetType: 'Activity',
      targetId: target,
      metadata: { merged: others.length },
      request,
    });
    return ok({ id: target });
  } catch (error) {
    return failFrom(error);
  }
}
