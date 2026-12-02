import { prisma } from '@/app/db';
import { guardAdminActor } from '@/lib/activities/approval';
import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { describeAuditEvents } from '@/lib/audit/describe';
import { logger } from '@/lib/logger';
import { NextRequest } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

// Internal ids: cuid for most rows, uuid for users created by Clerk sync.
const idSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

const querySchema = z.object({
  /** Action code or prefix, e.g. "admin." or "security.admin_denied". */
  action: z
    .string()
    .regex(/^[a-z_.]{1,60}$/)
    .optional(),
  actorId: idSchema.optional(),
  targetId: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** id of the last event of the previous page. */
  cursor: z.string().cuid().optional(),
});

/**
 * Read-only view of the audit trail (newest first), with the names of the
 * people and items involved looked up at read time (lib/audit/describe.ts).
 * There is deliberately no update or delete endpoint: the only removal is
 * the retention purge.
 */
export async function GET(request: NextRequest) {
  const admin = await guardAdminActor();
  if ('response' in admin) return admin.response;

  try {
    const parsed = querySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams)
    );
    if (!parsed.success) {
      return apiError('Filtro inválido.', 400, { noStore: true });
    }
    const { action, actorId, targetId, limit, cursor } = parsed.data;

    await recordAudit({
      action: AuditAction.AUDIT_READ,
      actorType: 'ADMIN',
      actorId: admin.dbUserId,
      request,
      metadata: { action: action ?? null },
    });

    const rows = await prisma.auditEvent.findMany({
      where: {
        ...(action && { action: { startsWith: action } }),
        ...(actorId && { actorId }),
        ...(targetId && { targetId }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });

    const page = rows.slice(0, limit);
    const names = await describeAuditEvents(page);

    return apiOk(
      {
        events: page.map((e) => ({
          ...e,
          createdAt: e.createdAt.toISOString(),
          names: names.get(e.id) ?? null,
        })),
        nextCursor: rows.length > limit ? page[page.length - 1].id : null,
      },
      { noStore: true }
    );
  } catch (error) {
    logger.error('audit-events', 'Failed to read audit events', error);
    return apiError('Não foi possível carregar o registro.', 500, {
      noStore: true,
    });
  }
}
