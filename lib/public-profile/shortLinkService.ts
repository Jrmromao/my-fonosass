import 'server-only';
import { prisma } from '@/app/db';
import { visibleClinicWhere } from '@/lib/clinics/access';
import { isClinicsEnabled, isPublicProfileEnabled } from '@/lib/features';
import { resolveHandle, isUniqueViolation } from '@/lib/public-handle';
import { logger } from '@/lib/logger';
import { isValidHandle } from './handle';
import { saoPauloDay } from './shortLink';
import { visibleProfileWhere } from './visibility';

/** Days shown in the panel (Q3: fixed 30-day window). */
export const CLICK_STATS_DAYS = 30;
/** Sources listed in the panel. */
export const CLICK_STATS_TOP_SOURCES = 5;

/**
 * Whether /@<handle> on the short domain should redirect (D3): the profile
 * or clinic that owns the handle is visible by the same rule as its page.
 * Anything else (invalid, unknown, hidden, flag off) is false, so the caller
 * answers one uniform 404.
 */
export async function isHandleLinkLive(
  handle: string,
  now: Date = new Date()
): Promise<boolean> {
  if (!isPublicProfileEnabled() || !isValidHandle(handle)) return false;
  const owner = await resolveHandle(prisma, handle);
  if (!owner) return false;
  if (owner.kind === 'PROFILE') {
    const row = await prisma.publicProfile.findFirst({
      where: { ...visibleProfileWhere(now), id: owner.profileId },
      select: { id: true },
    });
    return !!row;
  }
  if (!isClinicsEnabled()) return false;
  const row = await prisma.clinic.findFirst({
    where: { ...visibleClinicWhere(now), id: owner.clinicId },
    select: { id: true },
  });
  return !!row;
}

function dayDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

/**
 * +1 click for the handle, today (America/Sao_Paulo) and source (R3).
 * Best effort: runs after the redirect went out and never throws. Two first
 * clicks of the day at once can race on the unique key; the loser retries as
 * an update.
 */
export async function recordHandleClick(
  handle: string,
  source: string,
  now: Date = new Date()
): Promise<void> {
  const day = dayDate(saoPauloDay(now));
  const where = { handle_day_source: { handle, day, source } };
  try {
    try {
      await prisma.publicLinkClickDaily.upsert({
        where,
        create: { handle, day, source, count: 1 },
        update: { count: { increment: 1 } },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      await prisma.publicLinkClickDaily.update({
        where,
        data: { count: { increment: 1 } },
      });
    }
  } catch (error) {
    // The handle is public; no request data goes to the log.
    logger.warn('short-link', 'Failed to record a short link click', {
      handle,
      code: (error as { code?: string })?.code ?? 'unknown',
    });
  }
}

export interface HandleClickStats {
  total: number;
  /** Every day of the window, oldest first; dia = YYYY-MM-DD. */
  porDia: { dia: string; cliques: number }[];
  /** Top sources; origem "" = direct/unknown. */
  origens: { origem: string; cliques: number }[];
}

/** Last 30 days of clicks of one handle (R5, R7). */
export async function getHandleClickStats(
  handle: string,
  now: Date = new Date()
): Promise<HandleClickStats> {
  const today = dayDate(saoPauloDay(now));
  const days: string[] = [];
  for (let i = CLICK_STATS_DAYS - 1; i >= 0; i--) {
    days.push(
      new Date(today.getTime() - i * 86_400_000).toISOString().slice(0, 10)
    );
  }
  const rows = await prisma.publicLinkClickDaily.findMany({
    where: { handle, day: { gte: dayDate(days[0]), lte: today } },
    select: { day: true, source: true, count: true },
  });

  const perDay = new Map<string, number>();
  const perSource = new Map<string, number>();
  let total = 0;
  for (const row of rows) {
    const day = row.day.toISOString().slice(0, 10);
    perDay.set(day, (perDay.get(day) ?? 0) + row.count);
    perSource.set(row.source, (perSource.get(row.source) ?? 0) + row.count);
    total += row.count;
  }
  return {
    total,
    porDia: days.map((dia) => ({ dia, cliques: perDay.get(dia) ?? 0 })),
    origens: [...perSource.entries()]
      .map(([origem, cliques]) => ({ origem, cliques }))
      .sort((a, b) => b.cliques - a.cliques || a.origem.localeCompare(b.origem))
      .slice(0, CLICK_STATS_TOP_SOURCES),
  };
}
