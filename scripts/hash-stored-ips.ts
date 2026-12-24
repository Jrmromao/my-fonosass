/**
 * One-off backfill: pseudonymize the raw IPs already stored in the four
 * anonymous analytics tables (blog_likes, blog_views, resource_downloads,
 * resource_views), with the same HMAC the app now uses (lib/security/hashIp).
 * Rows already hashed ("h1:...") are skipped, so it is safe to re-run.
 *
 *   Dry run (default, writes nothing):
 *     IP_HASH_SECRET=... DATABASE_URL=... npx tsx scripts/hash-stored-ips.ts
 *   Apply:
 *     IP_HASH_SECRET=... DATABASE_URL=... npx tsx scripts/hash-stored-ips.ts --apply
 *
 * Use the SAME IP_HASH_SECRET as the environment whose database you target
 * (preview secret for AdF_preview, production secret for AdF_prod), or new
 * and old values will not match and blog likes can be toggled twice.
 * Consent records and audit events are NOT touched: the raw IP is evidence.
 */
import { PrismaClient } from '@prisma/client';
import { hashIp, isHashedIp } from '../lib/security/hashIp';

const APPLY = process.argv.includes('--apply');
const BATCH = 500;

const prisma = new PrismaClient();

type Row = { id: string; ipAddress: string | null };
type Table = {
  name: string;
  find: (cursor: string | undefined) => Promise<Row[]>;
  update: (id: string, ipAddress: string | null) => Promise<unknown>;
};

const page = (cursor: string | undefined) => ({
  take: BATCH,
  ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
  orderBy: { id: 'asc' as const },
  where: { ipAddress: { not: null } },
  select: { id: true, ipAddress: true },
});

const tables: Table[] = [
  {
    name: 'blog_views',
    find: (c) => prisma.blogView.findMany(page(c)),
    update: (id, ipAddress) =>
      prisma.blogView.update({ where: { id }, data: { ipAddress } }),
  },
  {
    name: 'resource_downloads',
    find: (c) => prisma.resourceDownload.findMany(page(c)),
    update: (id, ipAddress) =>
      prisma.resourceDownload.update({ where: { id }, data: { ipAddress } }),
  },
  {
    name: 'resource_views',
    find: (c) => prisma.resourceView.findMany(page(c)),
    update: (id, ipAddress) =>
      prisma.resourceView.update({ where: { id }, data: { ipAddress } }),
  },
  {
    // (postId, ipAddress) is unique and the HMAC is one-to-one, so hashing in
    // place cannot collide.
    name: 'blog_likes',
    find: (c) => prisma.blogLike.findMany(page(c)),
    update: (id, ipAddress) =>
      prisma.blogLike.update({ where: { id }, data: { ipAddress } }),
  },
];

async function main() {
  if (!process.env.IP_HASH_SECRET) {
    throw new Error('IP_HASH_SECRET is required (same value as the app uses).');
  }
  console.log(APPLY ? 'APPLY mode' : 'DRY RUN (add --apply to write)');

  for (const table of tables) {
    let cursor: string | undefined;
    let raw = 0;
    let hashed = 0;
    for (;;) {
      const rows = await table.find(cursor);
      if (rows.length === 0) break;
      cursor = rows[rows.length - 1].id;
      for (const row of rows) {
        if (isHashedIp(row.ipAddress)) {
          hashed++;
          continue;
        }
        raw++;
        if (APPLY) await table.update(row.id, hashIp(row.ipAddress));
      }
    }
    console.log(
      `${table.name}: ${raw} raw ${APPLY ? 'hashed now' : 'to hash'}, ${hashed} already hashed`
    );
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
