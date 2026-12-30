import { prisma } from '@/app/db';
import { isFreeSample } from '@/lib/access';
import { getOrCreateDbUser } from '@/lib/auth/dbUser';
import { getEffectiveAccess } from '@/lib/auth/viewAs';
import type { DownloadFailureReason } from '@/lib/files/download';
import {
  contentDisposition,
  downloadBaseName,
  extensionFor,
  pageFileName,
} from '@/lib/files/filename';
import { createS3Client } from '@/lib/files/s3Client';
import { recordAnonymousDownload } from '@/lib/stats/downloadStats';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { auth } from '@clerk/nextjs/server';
import { z } from 'zod';
import { logger } from '@/lib/logger';

const MAX_PAGES = 50;

const inputSchema = z.object({
  activityId: z.string().min(1).max(64),
  /** Pages to download. Missing or empty: every page of the activity. */
  fileIds: z.array(z.string().min(1).max(64)).max(MAX_PAGES).optional(),
});

export type ActivityDownloadResult =
  | {
      success: true;
      kind: 'single';
      url: string;
      fileName: string;
    }
  | {
      success: true;
      kind: 'pdf';
      pdfName: string;
      entries: { s3Key: string; fileType: string }[];
      bucket: string;
    }
  | {
      success: false;
      error: string;
      reason: DownloadFailureReason;
      requiresSubscription?: true;
    };

const fail = (
  reason: DownloadFailureReason,
  error: string,
  requiresSubscription?: true
) => ({
  success: false as const,
  error,
  reason,
  ...(requiresSubscription ? { requiresSubscription } : {}),
});

// Re-exported: app/api/activities/[id]/download/route.ts imports it from here.
export { createS3Client };

/**
 * Download of one activity: one page (signed URL) or several pages (one PDF
 * the route builds). Access rules are the same as resolveFileDownload
 * (lib/access.ts). The download counts ONCE per activity, whatever the number
 * of pages: one DownloadHistory row and one anonymous counter increment.
 */
export async function resolveActivityDownload(input: {
  activityId: string;
  fileIds?: string[];
}): Promise<ActivityDownloadResult> {
  try {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return fail('invalid', 'Atividade inválida.');

    const { userId } = await auth();
    if (!userId) {
      return fail('unauthenticated', 'Entre na sua conta para baixar.');
    }
    const user = await getOrCreateDbUser(userId);
    if (!user) return fail('not_found', 'Conta não encontrada.');

    const activity = await prisma.activity.findUnique({
      where: { id: parsed.data.activityId },
      select: {
        id: true,
        name: true,
        phoneme: true,
        type: true,
        status: true,
        // Same order as the library (page 1 first).
        files: {
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            s3Key: true,
            fileType: true,
            sizeInBytes: true,
          },
        },
      },
    });

    const access = await getEffectiveAccess(user);
    // Unpublished content is only for admins. Same message as "missing" so
    // ids can't be probed.
    if (
      !activity ||
      activity.files.length === 0 ||
      (activity.status !== 'PUBLISHED' && !access.isAdmin)
    ) {
      return fail('not_found', 'Atividade não encontrada.');
    }

    const allowed =
      access.isAdmin || access.subscribed || (await isFreeSample(activity.id));
    if (!allowed) {
      return fail(
        'subscription',
        'Assine o plano Profissional para baixar esta atividade.',
        true
      );
    }

    // Chosen pages, kept in page order. Ids of other activities are refused.
    const total = activity.files.length;
    const wanted = new Set(parsed.data.fileIds ?? []);
    if ([...wanted].some((id) => !activity.files.some((f) => f.id === id))) {
      return fail('invalid', 'Página inválida.');
    }
    const pages = activity.files
      .map((file, i) => ({ file, number: i + 1 }))
      .filter(({ file }) => wanted.size === 0 || wanted.has(file.id));

    const bucket = process.env.AWS_S3_BUCKET_NAME;
    if (!bucket) {
      logger.error(
        'activitydownload',
        'AWS_S3_BUCKET_NAME environment variable is not set'
      );
      return fail('error', 'Erro de configuração do servidor.');
    }

    const base = downloadBaseName(activity);
    const nameOf = (p: (typeof pages)[number]) =>
      pageFileName(base, extensionFor(p.file.fileType), {
        number: p.number,
        total,
      });
    const several = pages.length > 1;
    const savedName = several ? `${base}.pdf` : nameOf(pages[0]);

    let result: ActivityDownloadResult;
    if (several) {
      result = {
        success: true,
        kind: 'pdf',
        pdfName: savedName,
        bucket,
        entries: pages.map((p) => ({
          s3Key: p.file.s3Key,
          fileType: p.file.fileType,
        })),
      };
    } else {
      const url = await getSignedUrl(
        createS3Client(),
        new GetObjectCommand({
          Bucket: bucket,
          Key: pages[0].file.s3Key,
          ResponseContentDisposition: contentDisposition(savedName),
        }),
        { expiresIn: 300 }
      );
      result = { success: true, kind: 'single', url, fileName: savedName };
    }

    // One download per activity (see the function comment).
    await prisma.downloadHistory.create({
      data: {
        userId: user.id,
        activityId: activity.id,
        fileName: savedName,
        fileSize: pages.reduce((sum, p) => sum + p.file.sizeInBytes, 0),
      },
    });
    await recordAnonymousDownload(activity.id);

    return result;
  } catch (error) {
    logger.error(
      'activitydownload',
      'Error preparing activity download',
      error
    );
    return fail('error', 'Não foi possível gerar o download.');
  }
}
