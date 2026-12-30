import 'server-only';
import { prisma } from '@/app/db';
import { deleteObjects } from '@/lib/files/archive';
import { deletePreviews } from '@/lib/files/preview';
import { isWatermarkableImage, watermarkImage } from '@/lib/images/watermark';
import {
  validateFile,
  validateFileContentAsync,
} from '@/lib/security/fileValidation';
import PDFService from '@/services/PDFService';
import S3Service from '@/services/S3Service';
import { Buffer } from 'buffer';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { MAX_PAGE_BYTES, MAX_PAGE_LABEL } from './uploadLimits';
import { logger } from '@/lib/logger';

// Activity pages (ActivityFile rows): one upload per request, shared by the
// create dialog (lib/actions/activity.action.ts) and the page editor
// (app/api/admin/activities/[id]/pages). Page order = upload order.

let logoBufferCache: Buffer | null = null;
async function loadWatermarkLogo(): Promise<Buffer> {
  if (!logoBufferCache) {
    // The app logo (trimmed, transparent background).
    logoBufferCache = await fs.readFile(
      path.join(process.cwd(), 'public', 'images', 'logo-trimmed.png')
    );
  }
  return logoBufferCache;
}

export type PageUploadResult =
  { ok: true; fileId: string } | { ok: false; error: string };

/**
 * Validate, watermark and store one page of an activity. The caller checks
 * permissions, the activity's status and the page count.
 */
export async function uploadActivityPage(input: {
  activityId: string;
  file: File;
  uploadedById: string;
}): Promise<PageUploadResult> {
  const { activityId, file, uploadedById } = input;

  if (file.size > MAX_PAGE_BYTES) {
    return { ok: false, error: `Cada página pode ter até ${MAX_PAGE_LABEL}.` };
  }

  // validateFile/validateFileContentAsync take a browser-like File.
  const fileValidation = validateFile(file as any);
  if (!fileValidation.valid) {
    logger.error('pages', 'File validation failed', fileValidation.error);
    return { ok: false, error: fileValidation.error ?? 'Arquivo inválido.' };
  }
  const contentValidation = await validateFileContentAsync(file as any);
  if (!contentValidation.valid) {
    logger.error(
      'pages',
      'File content validation failed',
      contentValidation.error
    );
    return { ok: false, error: contentValidation.error ?? 'Arquivo inválido.' };
  }

  const isPdf = file.type === 'application/pdf';
  if (!isPdf && !isWatermarkableImage(file.type)) {
    // GIF/WebP, documents etc. can't be watermarked: never publish them
    // without the logo.
    return { ok: false, error: 'Envie páginas em PDF, PNG ou JPG.' };
  }

  const safeFilename = fileValidation.sanitizedFilename || file.name;
  // A fresh id per upload, so two pages may share a file name without one
  // replacing the other's S3 object. The name is only for display; downloads
  // are named after the activity (lib/files/filename.ts).
  const s3Key = `${activityId}/${randomUUID()}-${safeFilename}`;

  try {
    const logoBuffer = await loadWatermarkLogo();
    const buffer = Buffer.from(await file.arrayBuffer());

    let stored: Buffer;
    let location: string | undefined;
    if (isPdf) {
      const result = await PDFService.getInstance().watermarkAndUploadPDF(
        buffer,
        logoBuffer,
        s3Key
      );
      stored = buffer;
      location = result.Location;
    } else {
      // Images stay images (previews and free samples need them), with the
      // logo burned in.
      stored = await watermarkImage(buffer, logoBuffer, file.type);
      const result = await S3Service.getInstance().uploadFile(
        s3Key,
        stored,
        file.type
      );
      location = result.Location;
    }

    // After the last page, also in a merged activity.
    const last = await prisma.activityFile.findFirst({
      where: { activityId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    const row = await prisma.activityFile.create({
      data: {
        activityId,
        name: safeFilename,
        s3Key,
        s3Url: location || '',
        fileType: file.type,
        sizeInBytes: stored.length,
        uploadedById,
        position: last?.position ?? 0,
      },
      select: { id: true },
    });
    return { ok: true, fileId: row.id };
  } catch (error) {
    logger.error('pages', 'Error processing file', error);
    return { ok: false, error: 'Erro ao processar arquivo. Tente novamente.' };
  }
}

/**
 * Delete pages of one activity (rows, S3 objects, cached previews). Ids that
 * don't belong to the activity are ignored. Returns how many were deleted.
 */
export async function deleteActivityPages(
  activityId: string,
  fileIds: string[]
): Promise<number> {
  if (fileIds.length === 0) return 0;
  const files = await prisma.activityFile.findMany({
    where: { activityId, id: { in: fileIds } },
    select: { id: true, s3Key: true },
  });
  if (files.length === 0) return 0;

  await prisma.activityFile.deleteMany({
    where: { activityId, id: { in: files.map((f) => f.id) } },
  });
  // Best effort: a stray object is harmless, a failed request is not.
  await deleteObjects(files.map((f) => f.s3Key));
  await Promise.all(files.map((f) => deletePreviews(f.id)));
  return files.length;
}
