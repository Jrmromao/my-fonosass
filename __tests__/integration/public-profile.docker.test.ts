/**
 * Perfil público against a real Postgres (yarn test:db): the visibility rule
 * (R3, R6), unique usernames (D6), consent on publish/unpublish (R2),
 * moderation (R9), the city listing with filters and pagination (R5), the
 * sitemap threshold (R8) and erasure with the user (R7).
 */
jest.unmock('@prisma/client');
jest.mock('server-only', () => ({}));
const mockUpload = jest.fn(async (..._a: unknown[]) => ({}));
const mockDelete = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('@/services/S3Service', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      uploadFile: (...a: unknown[]) => mockUpload(...a),
      deleteFile: (...a: unknown[]) => mockDelete(...a),
    }),
  },
}));

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

type Service = typeof import('@/lib/public-profile/service');
let svc: Service;

const PREFIX = 'pp_docker_';
const FLORIPA = 4205407;
const JOINVILLE = 4209102;

let seq = 0;
async function makeUser(opts: {
  sub?: {
    status: 'ACTIVE' | 'INACTIVE' | 'PAST_DUE';
    tier?: 'PRO' | 'FREE';
    end?: Date | null;
  } | null;
}) {
  seq += 1;
  const user = await prisma.user.create({
    data: {
      clerkUserId: `${PREFIX}${seq}_${Date.now()}`,
      email: `${PREFIX}${seq}_${Date.now()}@example.com`,
      fullName: 'Teste',
    },
  });
  if (opts.sub !== null) {
    const sub = opts.sub ?? { status: 'ACTIVE' as const };
    await prisma.subscription.create({
      data: {
        userId: user.id,
        tier: sub.tier ?? 'PRO',
        status: sub.status,
        currentPeriodEnd:
          sub.end === undefined ? new Date(Date.now() + 86_400_000) : sub.end,
      },
    });
  }
  return user.id;
}

/** "Fono A" -> "fono.a" (explicit usernames keep the assertions readable). */
const usernameOf = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.');

async function makeProfile(
  userId: string,
  overrides: Partial<{
    instagram: string;
    website: string;
    username: string;
    displayName: string;
    cityIbgeCode: number;
    specialties: ('LINGUAGEM' | 'TEA' | 'VOZ')[];
    modalities: ('PRESENCIAL' | 'ONLINE')[];
  }> = {}
) {
  const displayName = overrides.displayName ?? 'Ana Souza';
  const { profile } = await svc.saveProfile(userId, {
    username: overrides.username ?? usernameOf(displayName),
    displayName,
    crfa: '3-11387',
    uf: 'SC',
    cityIbgeCode: overrides.cityIbgeCode ?? FLORIPA,
    neighborhood: undefined,
    specialties: overrides.specialties ?? ['LINGUAGEM'],
    ageGroups: ['CRIANCAS'],
    modalities: overrides.modalities ?? ['PRESENCIAL'],
    bio: undefined,
    whatsapp: '48991927516',
    instagram: overrides.instagram,
    website: overrides.website,
    includeFamilyPage: true,
  });
  return profile;
}

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { clerkUserId: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  await prisma.consentAuditLog.deleteMany({
    where: { consentRecord: { userId: { in: ids } } },
  });
  await prisma.consentRecord.deleteMany({ where: { userId: { in: ids } } });
  await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

describe('perfil público (real DB)', () => {
  beforeAll(async () => {
    svc = await import('@/lib/public-profile/service');
  });
  beforeEach(cleanup);
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  describe('visibility', () => {
    it('should show a published profile of an active subscriber and hide every other case', async () => {
      const cases = {
        active: await makeUser({}),
        inactive: await makeUser({ sub: { status: 'INACTIVE' } }),
        pastDue: await makeUser({ sub: { status: 'PAST_DUE' } }),
        expired: await makeUser({
          sub: { status: 'ACTIVE', end: new Date(Date.now() - 1000) },
        }),
        noEnd: await makeUser({ sub: { status: 'ACTIVE', end: null } }),
        freeTier: await makeUser({ sub: { status: 'ACTIVE', tier: 'FREE' } }),
        noSub: await makeUser({ sub: null }),
        blocked: await makeUser({}),
        unpublished: await makeUser({}),
      };
      const slugs: Record<string, string> = {};
      for (const [name, userId] of Object.entries(cases)) {
        await makeProfile(userId, { displayName: `Fono ${name}` });
        if (name !== 'unpublished') {
          const p = await svc.publishProfile(userId);
          slugs[name] = p.slug!;
        }
      }
      const blockedProfile = await svc.getOwnProfile(cases.blocked);
      await svc.setModeration(blockedProfile!.id, true);
      // Defense in depth: even if a row ends up published while blocked, it
      // must stay hidden.
      await prisma.publicProfile.update({
        where: { id: blockedProfile!.id },
        data: { published: true },
      });

      const visible = async (name: string) =>
        !!slugs[name] && !!(await svc.getVisibleProfileBySlug(slugs[name]));
      expect(await visible('active')).toBe(true);
      expect(await visible('noEnd')).toBe(true);
      for (const hidden of [
        'inactive',
        'pastDue',
        'expired',
        'freeTier',
        'noSub',
        'blocked',
      ]) {
        expect([hidden, await visible(hidden)]).toEqual([hidden, false]);
      }
      expect(await svc.isProfileVisible(cases.unpublished)).toBe(false);
      expect(await svc.isProfileVisible(cases.active)).toBe(true);
    });

    it('should hide the profile when the subscription lapses and show it again when renewed, without touching the profile (R6)', async () => {
      const userId = await makeUser({});
      await makeProfile(userId);
      const { slug } = await svc.publishProfile(userId);

      await prisma.subscription.update({
        where: { userId },
        data: { status: 'INACTIVE' },
      });
      expect(await svc.getVisibleProfileBySlug(slug!)).toBeNull();

      await prisma.subscription.update({
        where: { userId },
        data: { status: 'ACTIVE' },
      });
      expect((await svc.getVisibleProfileBySlug(slug!))?.displayName).toBe(
        'Ana Souza'
      );
    });

    it('should return the profile of the slug asked for, not another visible one', async () => {
      const a = await makeUser({});
      const b = await makeUser({ sub: { status: 'INACTIVE' } });
      await makeProfile(a, { displayName: 'Fono Visivel' });
      await makeProfile(b, { displayName: 'Fono Oculta' });
      await svc.publishProfile(a);
      const hidden = await svc.publishProfile(b);
      expect(await svc.getVisibleProfileBySlug(hidden.slug!)).toBeNull();
      expect(await svc.getVisibleProfileBySlug('nao-existe')).toBeNull();
      expect(
        (await svc.getVisibleProfileBySlug('fono.visivel'))?.displayName
      ).toBe('Fono Visivel');
    });

    it('should store and expose the Instagram handle and website', async () => {
      const userId = await makeUser({});
      await makeProfile(userId, {
        instagram: 'ana.fono',
        website: 'https://fonoana.com.br',
      });
      const { slug } = await svc.publishProfile(userId);
      expect(await svc.getVisibleProfileBySlug(slug!)).toMatchObject({
        instagram: 'ana.fono',
        website: 'https://fonoana.com.br',
      });
    });

    it('should never expose the user id or moderation flags on public reads', async () => {
      const userId = await makeUser({});
      await makeProfile(userId);
      const { slug } = await svc.publishProfile(userId);
      const view = (await svc.getVisibleProfileBySlug(slug!)) as Record<
        string,
        unknown
      >;
      expect(view.userId).toBeUndefined();
      expect(view.id).toBeUndefined();
      expect(view.moderationBlocked).toBeUndefined();
    });
  });

  describe('publish / unpublish', () => {
    it('should keep usernames unique and free the old one when it changes (D6)', async () => {
      const a = await makeUser({});
      const b = await makeUser({});
      await makeProfile(a, { username: 'ana.souza' });
      await expect(
        makeProfile(b, { username: 'ana.souza' })
      ).rejects.toMatchObject({ status: 409 });
      expect(await svc.isUsernameAvailable(b, 'ana.souza')).toBe(false);
      expect(await svc.isUsernameAvailable(a, 'ana.souza')).toBe(true); // her own

      const { previousSlug } = await svc.saveProfile(a, {
        username: 'ana.fono',
        displayName: 'Ana Souza',
        crfa: '3-11387',
        uf: 'SC',
        cityIbgeCode: FLORIPA,
        specialties: ['LINGUAGEM'],
        ageGroups: ['CRIANCAS'],
        modalities: ['PRESENCIAL'],
        whatsapp: '48991927516',
        includeFamilyPage: true,
      } as Parameters<Service['saveProfile']>[1]);
      expect(previousSlug).toBe('ana.souza');
      expect((await makeProfile(b, { username: 'ana.souza' })).slug).toBe(
        'ana.souza'
      );
      expect((await svc.publishProfile(a)).slug).toBe('ana.fono');
    });

    it('should refuse to publish an unsaved profile (404) or a blocked one (403)', async () => {
      const userId = await makeUser({});
      await expect(svc.publishProfile(userId)).rejects.toMatchObject({
        status: 404,
      });
      const profile = await makeProfile(userId);
      await svc.setModeration(profile.id, true);
      await expect(svc.publishProfile(userId)).rejects.toMatchObject({
        status: 403,
      });
      await svc.setModeration(profile.id, false);
      expect((await svc.publishProfile(userId)).published).toBe(true);
    });

    it('should record consent on publish and withdraw it on unpublish, with audit entries', async () => {
      const userId = await makeUser({});
      await makeProfile(userId);
      await svc.publishProfile(userId);
      const granted = await prisma.consentRecord.findFirstOrThrow({
        where: { userId, consentType: 'PUBLIC_PROFILE' },
      });
      expect(granted.granted).toBe(true);
      expect(granted.legalBasis).toBe('CONSENT');

      await svc.unpublishProfile(userId);
      const withdrawn = await prisma.consentRecord.findUniqueOrThrow({
        where: { id: granted.id },
      });
      expect(withdrawn.granted).toBe(false);
      expect(withdrawn.withdrawnAt).not.toBeNull();
      expect(
        (
          await prisma.consentAuditLog.findMany({
            where: { consentRecordId: granted.id },
          })
        )
          .map((l) => l.action)
          .sort()
      ).toEqual(['GRANTED', 'WITHDRAWN']);
    });

    it('should unpublish when an admin blocks the profile', async () => {
      const userId = await makeUser({});
      const profile = await makeProfile(userId);
      await svc.publishProfile(userId);
      const blocked = await svc.setModeration(profile.id, true);
      expect(blocked).toMatchObject({
        moderationBlocked: true,
        published: false,
      });
      await expect(svc.setModeration('missing-id', true)).rejects.toMatchObject(
        { status: 404 }
      );
    });
  });

  describe('city listing and sitemap', () => {
    it('should list only visible profiles of the city, filter and paginate in the database', async () => {
      const make = async (
        name: string,
        extra: Parameters<typeof makeProfile>[1],
        publish = true
      ) => {
        const userId = await makeUser({});
        await makeProfile(userId, { displayName: name, ...extra });
        if (publish) await svc.publishProfile(userId);
      };
      await make('Fono A', {
        specialties: ['LINGUAGEM'],
        modalities: ['PRESENCIAL'],
      });
      await make('Fono B', { specialties: ['TEA'], modalities: ['ONLINE'] });
      await make('Fono C', {
        specialties: ['TEA', 'VOZ'],
        modalities: ['PRESENCIAL', 'ONLINE'],
      });
      await make('Fono D', { specialties: ['TEA'] }, false); // not published
      await make('Fono E', { cityIbgeCode: JOINVILLE }); // other city

      const all = await svc.listCityProfiles({
        uf: 'SC',
        cityIbgeCode: FLORIPA,
      });
      expect(all.profiles.map((p) => p.displayName)).toEqual([
        'Fono A',
        'Fono B',
        'Fono C',
      ]);
      expect(all).toMatchObject({ total: 3, cityTotal: 3, totalPages: 1 });

      const tea = await svc.listCityProfiles({
        uf: 'SC',
        cityIbgeCode: FLORIPA,
        specialty: 'TEA',
      });
      expect(tea.profiles.map((p) => p.displayName)).toEqual([
        'Fono B',
        'Fono C',
      ]);
      expect(tea).toMatchObject({ total: 2, cityTotal: 3 });

      const teaOnline = await svc.listCityProfiles({
        uf: 'SC',
        cityIbgeCode: FLORIPA,
        specialty: 'TEA',
        modality: 'ONLINE',
      });
      expect(teaOnline.total).toBe(2);

      const page2 = await svc.listCityProfiles({
        uf: 'SC',
        cityIbgeCode: FLORIPA,
        page: 2,
        pageSize: 2,
      });
      expect(page2.profiles.map((p) => p.displayName)).toEqual(['Fono C']);
      expect(page2).toMatchObject({ page: 2, totalPages: 2 });
    });

    it('should list cities with visible profiles, with counts, optionally for one state', async () => {
      for (const [name, city, publish] of [
        ['Fono F1', FLORIPA, true],
        ['Fono F2', FLORIPA, true],
        ['Fono F3', FLORIPA, false],
        ['Fono J1', JOINVILLE, true],
      ] as const) {
        const userId = await makeUser({});
        await makeProfile(userId, { displayName: name, cityIbgeCode: city });
        if (publish) await svc.publishProfile(userId);
      }
      const hidden = await makeUser({ sub: { status: 'INACTIVE' } });
      await makeProfile(hidden, {
        displayName: 'Fono Oculta J',
        cityIbgeCode: JOINVILLE,
      });
      await svc.publishProfile(hidden);

      const all = await svc.listCitiesWithProfiles();
      expect(all.map((c) => [c.uf, c.slug, c.count])).toEqual([
        ['SC', 'florianopolis', 2],
        ['SC', 'joinville', 1],
      ]);
      expect(await svc.listCitiesWithProfiles('SC')).toHaveLength(2);
      expect(await svc.listCitiesWithProfiles('SP')).toEqual([]);
    });

    it('should list in the sitemap every visible profile and only cities with 3 or more', async () => {
      for (const name of ['Fono 1', 'Fono 2', 'Fono 3']) {
        const userId = await makeUser({});
        await makeProfile(userId, { displayName: name });
        await svc.publishProfile(userId);
      }
      const lonely = await makeUser({});
      await makeProfile(lonely, {
        displayName: 'Fono Joinville',
        cityIbgeCode: JOINVILLE,
      });
      await svc.publishProfile(lonely);

      const { profiles, cities } = await svc.sitemapEntries();
      expect(profiles.map((p) => p.slug).sort()).toEqual([
        'fono.1',
        'fono.2',
        'fono.3',
        'fono.joinville',
      ]);
      expect(cities).toEqual([
        expect.objectContaining({ uf: 'SC', citySlug: 'florianopolis' }),
      ]);
    });
  });

  describe('photo', () => {
    const png = () =>
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('sharp')({
        create: {
          width: 64,
          height: 64,
          channels: 3,
          background: { r: 9, g: 9, b: 9 },
        },
      })
        .png()
        .toBuffer() as Promise<Buffer>;

    it('should store a re-encoded photo, replace the old object and expose only a URL without the user id', async () => {
      const userId = await makeUser({});
      await makeProfile(userId);
      await expect(
        svc.setPhoto(await makeUser({}), await png())
      ).rejects.toMatchObject({ status: 404 });

      const first = await svc.setPhoto(userId, await png());
      expect(first.photoKey).toMatch(
        new RegExp(`^public-profiles/${userId}/.+\\.webp$`)
      );
      expect(mockUpload).toHaveBeenCalledWith(
        first.photoKey,
        expect.any(Buffer),
        'image/webp'
      );

      const second = await svc.setPhoto(userId, await png());
      expect(second.photoKey).not.toBe(first.photoKey);
      expect(mockDelete).toHaveBeenCalledWith(
        expect.anything(),
        first.photoKey
      );

      const { slug } = await svc.publishProfile(userId);
      const view = (await svc.getVisibleProfileBySlug(slug!)) as Record<
        string,
        unknown
      >;
      expect(view.photoKey).toBeUndefined();
      expect(view.photoUrl).toMatch(/^\/api\/perfil-publico\/foto\//);
      expect(String(view.photoUrl)).not.toContain(userId);
      expect(await svc.getVisiblePhotoKey(slug!)).toBe(second.photoKey);

      await svc.unpublishProfile(userId);
      expect(await svc.getVisiblePhotoKey(slug!)).toBeNull();

      const removed = await svc.removePhoto(userId);
      expect(removed?.photoKey).toBeNull();
      expect(mockDelete).toHaveBeenCalledWith(
        expect.anything(),
        second.photoKey
      );
    });
  });

  it('should delete the profile together with the user (R7)', async () => {
    const userId = await makeUser({ sub: null });
    await makeProfile(userId);
    await prisma.user.delete({ where: { id: userId } });
    expect(await prisma.publicProfile.count({ where: { userId } })).toBe(0);
  });
});
