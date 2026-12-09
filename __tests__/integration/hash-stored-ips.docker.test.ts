/**
 * scripts/hash-stored-ips.ts against a real Postgres (yarn test:db): the
 * backfill that pseudonymizes IPs already stored in the four anonymous
 * analytics tables. Runs the real script in a child process.
 */
jest.unmock('@prisma/client');

import { PrismaClient } from '@prisma/client';
import { execFileSync } from 'node:child_process';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});
const SECRET = 'backfill-test-secret';
const RAW = ['203.0.113.9', '203.0.113.10', '2001:db8::1'];

const run = (...args: string[]) =>
  execFileSync('npx', ['tsx', 'scripts/hash-stored-ips.ts', ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, IP_HASH_SECRET: SECRET },
  });

let postId: string;
let resourceId: string;
let creator: string;

describe('hash-stored-ips backfill (real DB)', () => {
  beforeAll(async () => {
    creator = (await prisma.user.findFirstOrThrow()).id;
    const post = await prisma.blogPost.create({
      data: { slug: `backfill-${Date.now()}`, title: 't' },
    });
    postId = post.id;
    const resource = await prisma.resource.create({
      data: {
        title: 'r',
        description: 'd',
        type: 'GUIDE',
        category: 'x',
        ageGroup: '3-5',
        tags: [],
        downloadUrl: '/d',
        viewUrl: '/v',
        createdById: creator,
      },
    });
    resourceId = resource.id;

    await prisma.blogView.create({ data: { postId, ipAddress: RAW[0] } });
    await prisma.blogLike.createMany({
      data: RAW.map((ipAddress) => ({ postId, ipAddress })),
    });
    await prisma.resourceView.create({
      data: { resourceId, ipAddress: RAW[1] },
    });
    await prisma.resourceDownload.create({
      data: { resourceId, ipAddress: RAW[2], userId: null },
    });
    // Evidence tables must be left alone.
    await prisma.consentRecord.create({
      data: {
        userId: creator,
        consentType: 'DATA_PROCESSING',
        purpose: 'teste',
        legalBasis: 'CONSENT',
        granted: true,
        ipAddress: RAW[0],
      },
    });
  });

  afterAll(async () => {
    await prisma.consentRecord.deleteMany({ where: { userId: creator } });
    await prisma.resource.delete({ where: { id: resourceId } });
    await prisma.blogPost.delete({ where: { id: postId } });
    await prisma.$disconnect();
  });

  it('should change nothing in a dry run', async () => {
    const out = run();
    expect(out).toContain('DRY RUN');
    expect(
      await prisma.blogLike.count({ where: { ipAddress: { in: RAW } } })
    ).toBe(3);
  });

  it('should hash every raw IP with --apply, keeping likes unique', async () => {
    run('--apply');
    const stored = [
      ...(await prisma.blogView.findMany({ where: { postId } })),
      ...(await prisma.blogLike.findMany({ where: { postId } })),
      ...(await prisma.resourceView.findMany({ where: { resourceId } })),
      ...(await prisma.resourceDownload.findMany({ where: { resourceId } })),
    ].map((r) => r.ipAddress);

    expect(stored).toHaveLength(6);
    for (const ip of stored) expect(ip).toMatch(/^h1:[0-9a-f]{32}$/);
    expect(JSON.stringify(stored)).not.toMatch(/203\.0\.113|2001:db8/);
    const likes = await prisma.blogLike.findMany({ where: { postId } });
    expect(new Set(likes.map((l) => l.ipAddress)).size).toBe(3);
  });

  it('should leave consent records (legal evidence) untouched', async () => {
    const consent = await prisma.consentRecord.findFirstOrThrow({
      where: { userId: creator },
    });
    expect(consent.ipAddress).toBe(RAW[0]);
  });

  it('should be a no-op the second time', async () => {
    const before = await prisma.blogLike.findMany({
      where: { postId },
      orderBy: { id: 'asc' },
    });
    const out = run('--apply');
    expect(out).toContain('0 raw hashed now');
    const after = await prisma.blogLike.findMany({
      where: { postId },
      orderBy: { id: 'asc' },
    });
    expect(after.map((l) => l.ipAddress)).toEqual(
      before.map((l) => l.ipAddress)
    );
  });

  it('should refuse to run without IP_HASH_SECRET', () => {
    expect(() =>
      execFileSync('npx', ['tsx', 'scripts/hash-stored-ips.ts'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        stdio: 'pipe',
        env: { ...process.env, IP_HASH_SECRET: '' },
      })
    ).toThrow();
  });
});
