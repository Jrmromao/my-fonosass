/**
 * Seed the LOCAL dev database and, when LocalStack is configured, the local
 * S3 bucket. Idempotent: safe to run on every `yarn dev`.
 *
 * Run through scripts/seed-dev.sh, which refuses non-local databases and
 * loads the optional DEV_ADMIN_* variables from .env.local.
 *
 * Files: every activity gets 1 page (every 5th gets 2, to exercise the zip
 * download) as a PNG at <activityId>/<name>, the same layout real uploads use.
 * PNG, not PDF, because free samples must be images (lib/access.ts). Objects
 * are re-uploaded when missing, since LocalStack keeps data in memory only.
 */
import {
  CreateBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { PrismaClient, type ActivityType } from '@prisma/client';
import sharp from 'sharp';
import { createS3Client, s3Endpoint } from '../lib/files/s3Client';

const prisma = new PrismaClient();

const PHONEMES = [
  'P',
  'B',
  'T',
  'D',
  'K',
  'G',
  'F',
  'V',
  'S',
  'Z',
  'R',
  'L',
  'CH',
  'J',
  'M',
  'N',
];
const TYPES: ActivityType[] = ['SPEECH', 'LANGUAGE', 'COGNITIVE'];
const TYPE_LABELS: Partial<Record<ActivityType, string>> = {
  SPEECH: 'fala',
  LANGUAGE: 'linguagem',
  COGNITIVE: 'cognição',
};
const THEMES = [
  'Animais',
  'Comida',
  'Transporte',
  'Escola',
  'Natureza',
  'Corpo Humano',
  'Profissões',
  'Brinquedos',
  'Casa',
  'Roupas',
];
const COLORS = ['#fde2e4', '#e2ece9', '#dfe7fd', '#fff1c1', '#e9e3f5'];

async function seedAuthor() {
  const clerkUserId = process.env.DEV_ADMIN_CLERK_USER_ID;
  const email = process.env.DEV_ADMIN_EMAIL;
  if (clerkUserId && email) {
    const admin = await prisma.user.upsert({
      where: { clerkUserId },
      update: { role: 'ADMIN' },
      create: {
        clerkUserId,
        email,
        fullName: process.env.DEV_ADMIN_NAME || 'Admin Local',
        role: 'ADMIN',
      },
    });
    console.log(`Admin: ${email}`);
    return admin;
  }
  console.log('No DEV_ADMIN_* in .env.local: using a fake seed author.');
  return prisma.user.upsert({
    where: { clerkUserId: 'seed_author' },
    update: {},
    create: {
      clerkUserId: 'seed_author',
      email: 'seed-author@example.com',
      fullName: 'Autora de Teste',
      role: 'ADMIN',
    },
  });
}

async function seedActivities(authorId: string) {
  let count = 0;
  for (const p of PHONEMES) {
    for (let i = 0; i < THEMES.length; i++) {
      const type = TYPES[i % TYPES.length];
      const id = `act-${p}-${i}`;
      await prisma.activity.upsert({
        where: { id },
        update: {},
        create: {
          id,
          name: `${THEMES[i]} (Fonema /${p}/)`,
          description: `Exercício de ${TYPE_LABELS[type]} com o tema ${THEMES[i]} para o fonema /${p}/.`,
          type,
          phoneme: p,
          isPublic: true,
          status: 'PUBLISHED',
          createdById: authorId,
        },
      });
      count++;
    }
  }

  for (let i = 1; i <= 5; i++) {
    const id = `act-pending-${i}`;
    await prisma.activity.upsert({
      where: { id },
      update: {},
      create: {
        id,
        name: `Atividade pendente ${i}`,
        description: JSON.stringify({
          titulo: `Exercício ${i}`,
          objetivo: 'Trabalhar o fonema /R/',
          instrucoes: ['Passo 1', 'Passo 2'],
        }),
        type: 'SPEECH',
        phoneme: 'R',
        isPublic: false,
        status: 'PENDING_REVIEW',
        createdById: authorId,
      },
    });
  }

  const downloads = await prisma.downloadHistory.count({
    where: { userId: authorId },
  });
  if (downloads === 0) {
    const activities = await prisma.activity.findMany({
      take: 5,
      where: { status: 'PUBLISHED' },
    });
    for (const act of activities) {
      await prisma.downloadHistory.create({
        data: {
          userId: authorId,
          activityId: act.id,
          fileName: `${act.name}.pdf`,
        },
      });
    }
  }

  console.log(`Seeded: ${count} activities, 5 pending, download history`);
}

function escapeXml(value: string) {
  return value.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A4-ratio placeholder page with the activity name, so pages are told apart. */
async function pagePng(title: string, page: number, color: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1754">
    <rect width="100%" height="100%" fill="${color}"/>
    <rect x="60" y="60" width="1120" height="1634" fill="none" stroke="#1e293b" stroke-width="6" rx="24"/>
    <text x="620" y="760" font-family="Helvetica, Arial, sans-serif" font-size="64" font-weight="700" fill="#1e293b" text-anchor="middle">${escapeXml(title)}</text>
    <text x="620" y="860" font-family="Helvetica, Arial, sans-serif" font-size="44" fill="#475569" text-anchor="middle">Página ${page}</text>
    <text x="620" y="1640" font-family="Helvetica, Arial, sans-serif" font-size="32" fill="#64748b" text-anchor="middle">Arquivo de teste local</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function objectExists(s3: S3Client, bucket: string, key: string) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function seedFiles(authorId: string) {
  const endpoint = s3Endpoint();
  const bucket = process.env.AWS_S3_BUCKET_NAME;
  if (!endpoint || !bucket) {
    console.log('AWS_S3_ENDPOINT not set: skipping files (no LocalStack).');
    return;
  }

  const s3 = createS3Client();
  try {
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  } catch (error) {
    const name = (error as { name?: string }).name;
    if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists')
      throw error;
  }

  const activities = await prisma.activity.findMany({
    where: { id: { startsWith: 'act-' } },
    select: { id: true, name: true },
    orderBy: { id: 'asc' },
  });

  let uploaded = 0;
  for (const [index, act] of activities.entries()) {
    const pages = index % 5 === 0 ? 2 : 1;
    for (let page = 1; page <= pages; page++) {
      // Lowercase letters/digits after "c": passes z.string().cuid() in the routes.
      const fileId = `cseed${act.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}p${page}`;
      const name = `pagina-${page}.png`;
      const s3Key = `${act.id}/${name}`;

      let size = 0;
      if (!(await objectExists(s3, bucket, s3Key))) {
        const body = await pagePng(
          act.name,
          page,
          COLORS[index % COLORS.length]
        );
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: s3Key,
            Body: body,
            ContentType: 'image/png',
          })
        );
        size = body.length;
        uploaded++;
      }

      await prisma.activityFile.upsert({
        where: { id: fileId },
        update: size ? { sizeInBytes: size } : {},
        create: {
          id: fileId,
          activityId: act.id,
          name,
          s3Key,
          s3Url: `${endpoint}/${bucket}/${s3Key}`,
          fileType: 'image/png',
          sizeInBytes: size,
          uploadedById: authorId,
        },
      });
    }
  }
  console.log(`Files: ${uploaded} uploaded to s3://${bucket} (${endpoint})`);
}

async function main() {
  const author = await seedAuthor();
  await prisma.downloadLimit.upsert({
    where: { userId: author.id },
    update: {},
    create: { userId: author.id, downloads: 1 },
  });
  await seedActivities(author.id);
  await seedFiles(author.id);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
