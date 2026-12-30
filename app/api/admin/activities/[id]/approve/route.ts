export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import { refreshPublicCatalogPages } from '@/lib/cache/publicPages';
import {
  assertTransition,
  errorResponse,
  requireAdmin,
  type ActivityStatus,
} from '@/lib/activities/approval';
import { missingMetadata } from '@/lib/activities/batch';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { dbUserId } = await requireAdmin();

    const { id } = await params;

    const activity = await prisma.activity.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        fromBatch: true,
        name: true,
        description: true,
        type: true,
        phoneme: true,
      },
    });
    if (!activity) {
      return NextResponse.json(
        { error: 'Activity not found' },
        { status: 404 }
      );
    }

    assertTransition(activity.status as ActivityStatus, 'PUBLISHED');

    const missing = activity.fromBatch ? missingMetadata(activity) : [];
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Para aprovar falta: ${missing.join(', ')}.` },
        { status: 409 }
      );
    }

    await prisma.activity.update({
      where: { id },
      data: {
        status: 'PUBLISHED',
        isPublic: true,
        approvalToken: null,
        reviewedById: dbUserId,
        reviewedAt: new Date(),
      },
    });

    await recordAudit({
      action: AuditAction.ACTIVITY_APPROVE,
      actorType: 'ADMIN',
      actorId: dbUserId,
      targetType: 'activity',
      targetId: id,
      request,
    });
    refreshPublicCatalogPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    const { body, status } = errorResponse(error);
    return NextResponse.json(body, { status });
  }
}
