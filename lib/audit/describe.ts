import 'server-only';

import { prisma } from '@/app/db';
import { listPublicTopics } from '@/lib/publicTopics';

// Readable names for the audit page (/painel/auditoria). The trail itself
// stores ids only (prisma/schema.prisma, AuditEvent) so it survives account
// deletion; names are looked up when an admin reads it. A deleted user or
// activity shows as such instead of a name.

export interface AuditPerson {
  name: string;
  email: string;
}

export interface AuditEventNames {
  /** null when there is no actor id, or the user no longer exists. */
  actor: AuditPerson | null;
  actorDeleted: boolean;
  /** e.g. "Animais (Fonema /S/)", "Fonema /s/", "dezembro de 2026". */
  target: string | null;
  targetDeleted: boolean;
}

interface EventRef {
  id: string;
  actorId: string | null;
  targetType: string | null;
  targetId: string | null;
}

// "Fonema /R/ forte", not the library title "Fonema /R/" (ambiguous with r fraco).
const topicTitles = new Map(
  listPublicTopics().map((t) => [
    t.slug,
    t.shortName.startsWith('/') ? `Fonema ${t.shortName}` : t.shortName,
  ])
);

/** "2026-12" -> "dezembro de 2026" (free-sample selections are per month). */
function monthLabel(value: string): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return date.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

const idsOf = (events: EventRef[], type: string) => [
  ...new Set(
    events
      .filter((e) => e.targetType === type && e.targetId)
      .map((e) => e.targetId as string)
  ),
];

/** Names for a page of events, in two or three queries (no N+1). */
export async function describeAuditEvents(
  events: EventRef[]
): Promise<Map<string, AuditEventNames>> {
  const userIds = new Set<string>();
  for (const e of events) {
    if (e.actorId) userIds.add(e.actorId);
  }
  for (const id of idsOf(events, 'User')) userIds.add(id);
  const activityIds = idsOf(events, 'Activity');
  const correctionIds = idsOf(events, 'DataCorrectionRequest');

  const [users, activities, corrections] = await Promise.all([
    userIds.size
      ? prisma.user.findMany({
          where: { id: { in: [...userIds] } },
          select: { id: true, fullName: true, email: true },
        })
      : [],
    activityIds.length
      ? prisma.activity.findMany({
          where: { id: { in: activityIds } },
          select: { id: true, name: true },
        })
      : [],
    correctionIds.length
      ? prisma.dataCorrectionRequest.findMany({
          where: { id: { in: correctionIds } },
          select: { id: true, user: { select: { fullName: true } } },
        })
      : [],
  ]);

  const userById = new Map(
    users.map((u) => [u.id, { name: u.fullName, email: u.email }])
  );
  const activityName = new Map(activities.map((a) => [a.id, a.name]));
  const correctionOwner = new Map(
    corrections.map((c) => [c.id, c.user?.fullName ?? null])
  );

  const result = new Map<string, AuditEventNames>();
  for (const e of events) {
    const actor = e.actorId ? (userById.get(e.actorId) ?? null) : null;

    let target: string | null = null;
    let targetDeleted = false;
    if (e.targetType && e.targetId) {
      switch (e.targetType) {
        case 'Activity':
          target = activityName.get(e.targetId) ?? null;
          targetDeleted = target === null;
          break;
        case 'User': {
          const user = userById.get(e.targetId);
          target = user ? `${user.name} (${user.email})` : null;
          targetDeleted = !user;
          break;
        }
        case 'DataCorrectionRequest': {
          const owner = correctionOwner.get(e.targetId);
          target = owner ? `Pedido de ${owner}` : null;
          targetDeleted = !correctionOwner.has(e.targetId);
          break;
        }
        case 'LibraryTopicContent':
        case 'LibraryTopicPublicContent':
          target = topicTitles.get(e.targetId) ?? e.targetId;
          break;
        case 'FreeSampleSelection':
          target = monthLabel(e.targetId) ?? e.targetId;
          break;
        default:
          target = null;
      }
    }

    result.set(e.id, {
      actor,
      actorDeleted: Boolean(e.actorId) && actor === null,
      target,
      targetDeleted,
    });
  }
  return result;
}
