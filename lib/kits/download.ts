import 'server-only';
import { prisma } from '@/app/db';
import { getFreeSamples } from '@/lib/access';
import type { getEffectiveAccess } from '@/lib/auth/viewAs';
import { cleanPart, extensionFor } from '@/lib/files/filename';
import { mergeIntoPdf } from '@/lib/files/mergePdf';
import { createS3Client } from '@/lib/files/s3Client';
import type { ZipEntry } from '@/lib/files/zipStream';
import { recordAnonymousDownload } from '@/lib/stats/downloadStats';
import { GetObjectCommand } from '@aws-sdk/client-s3';

type Access = Awaited<ReturnType<typeof getEffectiveAccess>>;

export type KitDownload =
  | { ok: true; zipName: string; entries: ZipEntry[] }
  | { ok: false; reason: 'not_found' | 'subscription' };

/**
 * The files of a kit for one person: everything with full access, otherwise
 * this month's free ones. A folder named after the kit, one file per activity
 * (several pages become one PDF). Each activity counts as downloaded by her.
 */
export async function prepareKitDownload(
  slug: string,
  user: { id: string },
  access: Access
): Promise<KitDownload> {
  const kit = await prisma.kit.findFirst({
    where: { slug, published: true },
    select: {
      title: true,
      items: {
        where: { activity: { status: 'PUBLISHED', isPublic: true } },
        orderBy: { position: 'asc' },
        select: {
          activity: {
            select: {
              id: true,
              name: true,
              files: {
                orderBy: [
                  { position: 'asc' },
                  { createdAt: 'asc' },
                  { name: 'asc' },
                ],
                select: { s3Key: true, fileType: true, sizeInBytes: true },
              },
            },
          },
        },
      },
    },
  });
  const all = kit?.items.map((i) => i.activity).filter((a) => a.files.length);
  if (!kit || !all?.length) return { ok: false, reason: 'not_found' };

  const full = access.isAdmin || access.subscribed;
  const free = full ? null : new Set((await getFreeSamples()).map((s) => s.id));
  const activities = free ? all.filter((a) => free.has(a.id)) : all;
  if (!activities.length) return { ok: false, reason: 'subscription' };

  const bucket = process.env.AWS_S3_BUCKET_NAME || 'fonosapp';
  const s3 = createS3Client();
  const object = async (key: string) =>
    (await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))).Body!;
  const folder = cleanPart(kit.title) || 'Kit';

  const entries = activities.map((activity, i): ZipEntry => {
    const several = activity.files.length > 1;
    const ext = several ? 'pdf' : extensionFor(activity.files[0].fileType);
    const number = String(i + 1).padStart(2, '0');
    return {
      name: `${folder}/${number} - ${cleanPart(activity.name) || 'Atividade'}.${ext}`,
      open: async () => {
        if (!several) {
          return (await object(
            activity.files[0].s3Key
          )) as AsyncIterable<Uint8Array>;
        }
        const pages = await Promise.all(
          activity.files.map(async (file) => ({
            bytes: await (await object(file.s3Key)).transformToByteArray(),
            fileType: file.fileType,
          }))
        );
        const pdf = await mergeIntoPdf(pages);
        return (async function* () {
          yield pdf;
        })();
      },
    };
  });

  for (const [i, activity] of activities.entries()) {
    await prisma.downloadHistory.create({
      data: {
        userId: user.id,
        activityId: activity.id,
        fileName: entries[i].name,
        fileSize: activity.files.reduce((sum, f) => sum + f.sizeInBytes, 0),
      },
    });
    await recordAnonymousDownload(activity.id);
  }
  return { ok: true, zipName: `${folder}.zip`, entries };
}
