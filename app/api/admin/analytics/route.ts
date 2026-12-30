import { prisma } from '@/app/db';
import { guardAdmin } from '@/lib/activities/approval';
import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

// Aggregates only: counts per period, status, category and phoneme. No
// user-level data leaves this route (LGPD).

const WEEKS = 12;
const MONTHS = 6;

const DAY = 24 * 60 * 60 * 1000;

/** Monday 00:00 UTC of the week containing d (Postgres date_trunc('week')). */
function weekStart(d: Date): Date {
  const day = d.getUTCDay(); // 0 = Sunday
  const diff = (day + 6) % 7;
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff)
  );
}

const monthStart = (d: Date, offset = 0) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));

/** Percent change, or null when there is nothing to compare with. */
const growth = (current: number, previous: number): number | null =>
  previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;

type Bucket = { start: Date; count: number };

/** Fill the periods with no rows, so the chart has one bar per period. */
function fillBuckets(rows: Bucket[], starts: Date[]): Bucket[] {
  const byTime = new Map(
    rows.map((r) => [new Date(r.start).getTime(), r.count])
  );
  return starts.map((start) => ({
    start,
    count: byTime.get(start.getTime()) ?? 0,
  }));
}

export async function GET() {
  const denied = await guardAdmin();
  if (denied) return denied;

  try {
    const now = new Date();
    const thisMonth = monthStart(now);
    const lastMonth = monthStart(now, -1);
    const weekAgo = new Date(now.getTime() - 7 * DAY);

    const firstWeek = new Date(
      weekStart(now).getTime() - (WEEKS - 1) * 7 * DAY
    );
    const weekStarts = Array.from(
      { length: WEEKS },
      (_, i) => new Date(firstWeek.getTime() + i * 7 * DAY)
    );
    const firstMonth = monthStart(now, -(MONTHS - 1));
    const monthStarts = Array.from({ length: MONTHS }, (_, i) =>
      monthStart(firstMonth, i)
    );

    const [
      totalUsers,
      usersThisMonth,
      usersLastMonth,
      proUsers,
      published,
      publishedThisWeek,
      pendingReview,
      downloadsThisMonth,
      downloadsLastMonth,
      weeklyDownloads,
      monthlySignups,
      topActivities,
      byPhoneme,
      byType,
      publishedKits,
      kitDownloadsThisMonth,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gte: thisMonth } } }),
      prisma.user.count({
        where: { createdAt: { gte: lastMonth, lt: thisMonth } },
      }),
      prisma.user.count({
        where: { subscriptions: { status: 'ACTIVE', tier: 'PRO' } },
      }),
      prisma.activity.count({ where: { status: 'PUBLISHED' } }),
      prisma.activity.count({
        where: { status: 'PUBLISHED', reviewedAt: { gte: weekAgo } },
      }),
      prisma.activity.count({ where: { status: 'PENDING_REVIEW' } }),
      prisma.downloadHistory.count({
        where: { downloadedAt: { gte: thisMonth } },
      }),
      prisma.downloadHistory.count({
        where: { downloadedAt: { gte: lastMonth, lt: thisMonth } },
      }),
      // Parameterized ($queryRaw tagged template); counts per period only.
      prisma.$queryRaw<{ start: Date; count: number }[]>`
        SELECT date_trunc('week', "downloadedAt") AS start, COUNT(*)::int AS count
        FROM "download_history"
        WHERE "downloadedAt" >= ${firstWeek}
        GROUP BY 1`,
      prisma.$queryRaw<{ start: Date; count: number }[]>`
        SELECT date_trunc('month', "createdAt") AS start, COUNT(*)::int AS count
        FROM "User"
        WHERE "createdAt" >= ${firstMonth}
        GROUP BY 1`,
      prisma.downloadHistory.groupBy({
        by: ['activityId'],
        _count: { activityId: true },
        orderBy: { _count: { activityId: 'desc' } },
        take: 5,
      }),
      prisma.activity.groupBy({
        by: ['phoneme'],
        where: { status: 'PUBLISHED', phoneme: { not: '' } },
        _count: { phoneme: true },
        orderBy: { _count: { phoneme: 'desc' } },
      }),
      prisma.activity.groupBy({
        by: ['type'],
        where: { status: 'PUBLISHED' },
        _count: { type: true },
        orderBy: { _count: { type: 'desc' } },
      }),
      // Daily counters only: nothing about who downloaded. Every published
      // kit is listed, also at zero.
      prisma.kit.findMany({
        where: { published: true },
        select: {
          id: true,
          title: true,
          stats: { select: { downloads: true, views: true, signups: true } },
        },
      }),
      prisma.kitDailyStat.aggregate({
        where: { day: { gte: thisMonth } },
        _sum: { downloads: true },
      }),
    ]);
    const sum = (rows: number[]) => rows.reduce((total, n) => total + n, 0);
    const kits = publishedKits
      .map((k) => ({
        id: k.id,
        title: k.title,
        downloads: sum(k.stats.map((d) => d.downloads)),
        views: sum(k.stats.map((d) => d.views)),
        signups: sum(k.stats.map((d) => d.signups)),
      }))
      .sort((a, b) => b.downloads - a.downloads || b.views - a.views)
      .slice(0, 20);

    const topIds = topActivities.map((t) => t.activityId);
    const topDetails =
      topIds.length > 0
        ? await prisma.activity.findMany({
            where: { id: { in: topIds } },
            select: { id: true, name: true, phoneme: true, type: true },
          })
        : [];

    return NextResponse.json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          thisMonth: usersThisMonth,
          lastMonth: usersLastMonth,
          growth: growth(usersThisMonth, usersLastMonth),
          pro: proUsers,
          conversionRate:
            totalUsers > 0
              ? Math.round((proUsers / totalUsers) * 1000) / 10
              : 0,
          monthly: fillBuckets(monthlySignups, monthStarts),
        },
        library: {
          published,
          publishedThisWeek,
          pendingReview,
          byPhoneme: byPhoneme.map((p) => ({
            phoneme: p.phoneme,
            count: p._count.phoneme,
          })),
          byType: byType.map((t) => ({ type: t.type, count: t._count.type })),
        },
        kits: {
          downloadsThisMonth: kitDownloadsThisMonth._sum.downloads ?? 0,
          top: kits,
        },
        downloads: {
          thisMonth: downloadsThisMonth,
          lastMonth: downloadsLastMonth,
          growth: growth(downloadsThisMonth, downloadsLastMonth),
          weekly: fillBuckets(weeklyDownloads, weekStarts),
          top: topActivities.map((t) => {
            const a = topDetails.find((d) => d.id === t.activityId);
            return {
              id: t.activityId,
              name: a?.name ?? 'Atividade removida',
              phoneme: a?.phoneme ?? '',
              type: a?.type ?? '',
              count: t._count.activityId,
            };
          }),
        },
      },
    });
  } catch (error) {
    logger.error('analytics', 'Analytics error', error);
    return NextResponse.json(
      { success: false, error: 'Não foi possível carregar os números.' },
      { status: 500 }
    );
  }
}
