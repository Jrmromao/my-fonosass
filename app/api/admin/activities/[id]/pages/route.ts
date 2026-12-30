export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import {
  fail,
  failFrom,
  guardActivityChange,
  ok,
} from '@/lib/activities/adminRoute';
import { requireAdmin } from '@/lib/activities/approval';
import { uploadActivityPage } from '@/lib/activities/pages';
import { MAX_ACTIVITY_PAGES } from '@/lib/activities/uploadLimits';
import { createS3Client } from '@/lib/files/s3Client';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { NextRequest } from 'next/server';
import { z } from 'zod';

// Admin page editor for an existing activity.
//   GET  -> the activity's pages in order, each with a short-lived URL
//           (images also as thumbnailUrl).
//   POST -> add one page (multipart: file, removing[]). One page per request
//           keeps the body under Vercel's ~4.5 MB cap. Removals are applied
//           afterwards by ./apply, so pages being removed in the same edit
//           don't count against the limit here.

const s3 = createS3Client();
const BUCKET = process.env.AWS_S3_BUCKET_NAME || 'fonosapp';
const idSchema = z.string().min(1).max(64);
const removingSchema = z.array(idSchema).max(MAX_ACTIVITY_PAGES);

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const id = idSchema.safeParse((await params).id);
    if (!id.success) return fail('Atividade não encontrada.', 404);

    const activity = await prisma.activity.findUnique({
      where: { id: id.data },
      select: {
        id: true,
        status: true,
        files: {
          // Same order as the library and downloads (page 1 first).
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }, { name: 'asc' }],
          select: { id: true, name: true, fileType: true, s3Key: true },
        },
      },
    });
    if (!activity) return fail('Atividade não encontrada.', 404);

    const pages = await Promise.all(
      activity.files.map(async (f) => {
        // Same signed URL for viewing any page (image or PDF); images also
        // use it as their thumbnail.
        const url = await getSignedUrl(
          s3,
          new GetObjectCommand({ Bucket: BUCKET, Key: f.s3Key }),
          { expiresIn: 300 }
        );
        return {
          id: f.id,
          name: f.name,
          fileType: f.fileType,
          url,
          thumbnailUrl: f.fileType.startsWith('image/') ? url : null,
        };
      })
    );

    return ok({ status: activity.status, pages });
  } catch (error) {
    return failFrom(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const g = await guardActivityChange(request, params);
    if ('response' in g) return g.response;

    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!form || !(file instanceof File)) {
      return fail('Arquivo ausente.', 400);
    }
    const removing = removingSchema.safeParse(form.getAll('removing'));
    if (!removing.success) return fail('Dados inválidos.', 400);

    const activity = await prisma.activity.findUnique({
      where: { id: g.id },
      select: { id: true, status: true },
    });
    if (!activity) return fail('Atividade não encontrada.', 404);
    if (activity.status === 'ARCHIVED') {
      // Archived files live under archive/; restore the activity first.
      return fail('Restaure a atividade antes de editar as páginas.', 409);
    }

    // Pages that stay after this edit (ids not belonging here are ignored).
    const staying = await prisma.activityFile.count({
      where: { activityId: g.id, id: { notIn: removing.data } },
    });
    if (staying >= MAX_ACTIVITY_PAGES) {
      return fail(
        `Cada atividade pode ter até ${MAX_ACTIVITY_PAGES} páginas.`,
        409
      );
    }

    const result = await uploadActivityPage({
      activityId: g.id,
      file,
      uploadedById: g.adminId,
    });
    if (!result.ok) return fail(result.error, 400);

    return ok({ fileId: result.fileId });
  } catch (error) {
    return failFrom(error);
  }
}
