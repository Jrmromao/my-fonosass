import 'server-only';
import { prisma } from '@/app/db';
import { logger } from '@/lib/logger';
import { Prisma } from '@prisma/client';
import { sendEventEmail } from './historyEmails';
import {
  typesByRetention,
  type AccountEventType,
  type EventMetadata,
} from './eventTypes';

/**
 * Account history (docs/specs/historico-conta). Like the audit trail it never
 * breaks what it describes: errors are logged and swallowed.
 */

export const BILLING_RETENTION_MONTHS = 60;
export const OTHER_RETENTION_MONTHS = 12;
export const MAX_EMAIL_ATTEMPTS = 3;
const PAGE_SIZE = 20;

export interface AccountEventInput {
  userId: string;
  type: AccountEventType;
  clinicId?: string;
  metadata?: EventMetadata;
  /** Same key twice = same event (Stripe retries, repeated jobs). */
  dedupeKey?: string;
  /** Send the e-mail for this type and keep its result. */
  email?: boolean;
}

async function markEmail(id: string, sent: boolean): Promise<void> {
  try {
    await prisma.accountEvent.update({
      where: { id },
      data: {
        emailStatus: sent ? 'SENT' : 'FAILED',
        emailAttempts: { increment: 1 },
        ...(sent ? { emailSentAt: new Date() } : {}),
      },
    });
  } catch (error) {
    logger.error('account-history', 'Failed to mark e-mail', error, { id });
  }
}

async function send(input: AccountEventInput): Promise<boolean> {
  try {
    return await sendEventEmail({
      userId: input.userId,
      type: input.type,
      clinicId: input.clinicId ?? null,
      metadata: input.metadata ?? {},
    });
  } catch (error) {
    logger.error('account-history', 'Failed to send e-mail', error, {
      type: input.type,
    });
    return false;
  }
}

/**
 * Record an event and, when asked, send its e-mail. A repeated dedupeKey does
 * neither. If only the record fails, the e-mail still goes out.
 */
export async function recordAccountEvent(
  input: AccountEventInput
): Promise<void> {
  let id: string | null = null;
  try {
    const created = await prisma.accountEvent.create({
      data: {
        userId: input.userId,
        type: input.type,
        clinicId: input.clinicId ?? null,
        metadata: input.metadata ?? Prisma.JsonNull,
        dedupeKey: input.dedupeKey ?? null,
        emailStatus: input.email ? 'PENDING' : null,
      },
      select: { id: true },
    });
    id = created.id;
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return;
    logger.error('account-history', 'Failed to record event', error, {
      type: input.type,
    });
  }
  if (!input.email) return;
  const sent = await send(input);
  if (id) await markEmail(id, sent);
}

export async function listAccountEvents(
  where: { userId: string; clinicId: string | null },
  page: number
) {
  const [rows, total] = await Promise.all([
    prisma.accountEvent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        createdAt: true,
        type: true,
        metadata: true,
        emailStatus: true,
      },
    }),
    prisma.accountEvent.count({ where }),
  ]);
  return {
    rows,
    pagination: {
      page,
      limit: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    },
  };
}

const monthsAgo = (now: Date, months: number) => {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - months);
  return cutoff;
};

/** Daily: retry unsent e-mails and delete events past their retention. */
export async function runAccountHistoryJob(now: Date = new Date()) {
  const due = await prisma.accountEvent.findMany({
    where: {
      emailStatus: { in: ['PENDING', 'FAILED'] },
      emailAttempts: { lt: MAX_EMAIL_ATTEMPTS },
      // Leave a just-created one to the request that is sending it, and do
      // not send week-old news.
      createdAt: {
        lt: new Date(now.getTime() - 10 * 60_000),
        gt: new Date(now.getTime() - 7 * 86_400_000),
      },
    },
    take: 100,
  });
  let resent = 0;
  for (const event of due) {
    const sent = await send({
      userId: event.userId,
      type: event.type as AccountEventType,
      clinicId: event.clinicId ?? undefined,
      metadata: (event.metadata ?? {}) as EventMetadata,
    });
    await markEmail(event.id, sent);
    if (sent) resent += 1;
    else if (event.emailAttempts + 1 >= MAX_EMAIL_ATTEMPTS) {
      logger.error('account-history', 'E-mail given up', undefined, {
        id: event.id,
        type: event.type,
      });
    }
  }
  const purged = await prisma.accountEvent.deleteMany({
    where: {
      OR: [
        {
          type: { in: typesByRetention(true) },
          createdAt: { lt: monthsAgo(now, BILLING_RETENTION_MONTHS) },
        },
        {
          type: { in: typesByRetention(false) },
          createdAt: { lt: monthsAgo(now, OTHER_RETENTION_MONTHS) },
        },
      ],
    },
  });
  return { resent, purged: purged.count };
}
