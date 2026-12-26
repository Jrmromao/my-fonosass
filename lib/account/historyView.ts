import 'server-only';
import { prisma } from '@/app/db';
import { z } from 'zod';
import { eventLabel, type EventMetadata } from './eventTypes';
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

/** One page of a history, with professionals' names looked up in one query. */
export async function getHistoryPage(
  where: { userId: string; clinicId: string | null },
  page: number
) {
  const { rows, pagination } = await listAccountEvents(where, page);
  const meta = (value: unknown) => (value ?? {}) as EventMetadata;
  const ids = rows
    .map((r) => meta(r.metadata).memberUserId)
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
      names.get(String(meta(r.metadata).memberUserId)) ?? null
    ),
    email: !r.emailStatus
      ? null
      : r.emailStatus === 'SENT'
        ? 'sent'
        : 'not_sent',
  }));
  return { items, pagination };
}
