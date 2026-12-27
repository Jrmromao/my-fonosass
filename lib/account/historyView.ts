import 'server-only';
import { prisma } from '@/app/db';
import { z } from 'zod';
import {
  eventLabel,
  type AccountEventType,
  type EventMetadata,
} from './eventTypes';
import { listAccountEvents } from './history';

export const historyQuerySchema = z
  .object({ page: z.coerce.number().int().min(1).max(1000).default(1) })
  .strict();

export interface HistoryItem {
  id: string;
  createdAt: string;
  label: string;
  email: 'sent' | 'not_sent' | null;
}

// Events of a professional's relation with a clinic (on her own history).
const CLINIC_MEMBER_TYPES: AccountEventType[] = [
  'invite_received',
  'invite_declined',
  'seat_accepted',
  'joined_clinic',
  'billing_requested',
  'left_clinic',
  'removed_from_clinic',
  'access_ending',
  'access_reminder',
  'access_ended',
  'payment_resumed',
  'kept_own_subscription',
  'chose_free',
  'role_granted',
  'role_removed',
];

/**
 * Whether she has ever had to do with a clinic as a professional: a
 * membership now, or an event left from an invitation or an earlier one.
 */
export async function hasClinicRelation(userId: string): Promise<boolean> {
  const [memberships, events] = await Promise.all([
    prisma.clinicMember.count({ where: { userId } }),
    prisma.accountEvent.count({
      where: { userId, clinicId: null, type: { in: CLINIC_MEMBER_TYPES } },
    }),
  ]);
  return memberships + events > 0;
}

/** One page of a history, with professionals' names looked up in one query. */
export async function getHistoryPage(
  where: { userId: string; clinicId: string | null },
  page: number
) {
  const { rows, pagination } = await listAccountEvents(where, page);
  const meta = (value: unknown) => (value ?? {}) as EventMetadata;
  const ids = rows
    .flatMap((r) => [
      meta(r.metadata).memberUserId,
      meta(r.metadata).actorUserId,
    ])
    .filter((id): id is string => typeof id === 'string');
  const people = ids.length
    ? await prisma.user.findMany({
        where: { id: { in: [...new Set(ids)] } },
        select: { id: true, fullName: true },
      })
    : [];
  const names = new Map(people.map((p) => [p.id, p.fullName]));
  const items: HistoryItem[] = rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    label: eventLabel(
      r.type,
      meta(r.metadata),
      names.get(String(meta(r.metadata).memberUserId)) ?? null,
      names.get(String(meta(r.metadata).actorUserId)) ?? null
    ),
    email: !r.emailStatus
      ? null
      : r.emailStatus === 'SENT'
        ? 'sent'
        : 'not_sent',
  }));
  return { items, pagination };
}
