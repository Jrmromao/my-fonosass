export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import { errorResponse, requireAdmin } from '@/lib/activities/approval';
import { createS3Client } from '@/lib/files/s3Client';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { NextResponse } from 'next/server';

const s3 = createS3Client();
const BUCKET = process.env.AWS_S3_BUCKET_NAME || 'fonosapp';

export async function GET() {
  try {
    await requireAdmin();

    const activities = await prisma.activity.findMany({
      where: { status: 'PENDING_REVIEW' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        description: true,
        phoneme: true,
        type: true,
        status: true,
        fromBatch: true,
        createdAt: true,
        // Page 1 (same order as the library), for the list thumbnail.
        files: {
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }, { name: 'asc' }],
          select: { id: true, s3Key: true, fileType: true },
          take: 1,
        },
        // Shown in Revisão: who sent it and how many pages it has.
        createdBy: { select: { fullName: true } },
        _count: { select: { files: true } },
      },
    });

    return NextResponse.json({
      success: true,
      activities: await Promise.all(
        activities.map(async ({ _count, createdBy, ...activity }) => {
          const first = activity.files?.[0];
          return {
            ...activity,
            author: createdBy?.fullName ?? null,
            pageCount: _count?.files ?? 0,
            // Signed locally (no S3 request); images only.
            thumbnailUrl: first?.fileType?.startsWith('image/')
              ? await getSignedUrl(
                  s3,
                  new GetObjectCommand({ Bucket: BUCKET, Key: first.s3Key }),
                  { expiresIn: 3600 }
                )
              : null,
          };
        })
      ),
    });
  } catch (error) {
    const { body, status } = errorResponse(error);
    return NextResponse.json(body, { status });
  }
}
