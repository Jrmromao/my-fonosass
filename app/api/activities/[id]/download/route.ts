import {
  createS3Client,
  resolveActivityDownload,
} from '@/lib/files/activityDownload';
import type { DownloadFailureReason } from '@/lib/files/download';
import { contentDisposition } from '@/lib/files/filename';
import { mergeIntoPdf } from '@/lib/files/mergePdf';
import { logger } from '@/lib/logger';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const STATUS: Record<DownloadFailureReason, number> = {
  invalid: 400,
  unauthenticated: 401,
  subscription: 403,
  not_found: 404,
  error: 500,
};

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/**
 * Download of one activity. Body: { fileIds?: string[] } (pages; default all).
 * One page answers JSON with a signed URL. Several pages answer one PDF.
 * Either way it counts as ONE download. Access rules: lib/access.ts.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body: { fileIds?: unknown } = await request.json().catch(() => ({}));
  const fileIds = Array.isArray(body.fileIds)
    ? (body.fileIds as string[])
    : undefined;

  const result = await resolveActivityDownload({ activityId: id, fileIds });

  if (!result.success) {
    return NextResponse.json(
      {
        success: false,
        error: result.error,
        requiresSubscription: result.requiresSubscription ?? false,
      },
      { status: STATUS[result.reason], headers: NO_STORE }
    );
  }

  if (result.kind === 'single') {
    return NextResponse.json(
      {
        success: true,
        data: { url: result.url, fileName: result.fileName },
      },
      { headers: NO_STORE }
    );
  }

  try {
    const s3 = createS3Client();
    const files = await Promise.all(
      result.entries.map(async (entry) => {
        const object = await s3.send(
          new GetObjectCommand({ Bucket: result.bucket, Key: entry.s3Key })
        );
        return {
          bytes: await object.Body!.transformToByteArray(),
          fileType: entry.fileType,
        };
      })
    );
    const pdf = await mergeIntoPdf(files);
    return new Response(Buffer.from(pdf), {
      headers: {
        ...NO_STORE,
        'Content-Type': 'application/pdf',
        'Content-Disposition': contentDisposition(result.pdfName),
      },
    });
  } catch (error) {
    logger.error('activitydownload', 'Error building the PDF', error);
    return NextResponse.json(
      { success: false, error: 'Não foi possível gerar o download.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
