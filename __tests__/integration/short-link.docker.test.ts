/**
 * Short link against a real Postgres (yarn test:db),
 * docs/specs/encurtador-perfil: which handles redirect (R1, D3: same
 * visibility rule as the profile and clinic pages), click counting per day
 * and source (R3, D5), the 30-day stats (R5, R7) and the cascades when the
 * handle changes or the profile, clinic or account is deleted (R3).
 */
process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';

jest.unmock('@prisma/client');
jest.mock('server-only', () => ({}));
jest.mock('@/services/S3Service', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      uploadFile: async () => ({}),
      deleteFile: async () => undefined,
    }),
  },
}));
jest.mock('@/services/emailService', () => ({ EmailService: {} }));
jest.mock('@/lib/stripe', () => ({ stripe: {} }));

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

type Links = typeof import('@/lib/public-profile/shortLinkService');
type Clinics = typeof import('@/lib/clinics/service');
type Profiles = typeof import('@/lib/public-profile/service');
let links: Links;
let clinics: Clinics;
let profiles: Profiles;

const PREFIX = 'sl_docker_';
const CONCORDIA = 4204301;
const DAY = 86_400_000;

let seq = 0;
async function makeUser(subscribed = true) {
  seq += 1;
  const user = await prisma.user.create({
    data: {
      clerkUserId: `${PREFIX}${seq}_${Date.now()}`,
      email: `${PREFIX}${seq}_${Date.now()}@example.com`,
      fullName: `Fono ${seq}`,
    },
  });
  if (subscribed) {
    await prisma.subscription.create({
      data: {
        userId: user.id,
        tier: 'PRO',
        status: 'ACTIVE',
        currentPeriodEnd: new Date(Date.now() + 30 * DAY),
      },
    });
  }
  return user;
}

const profileInput = (username: string) =>
  ({
    username,
    displayName: 'Ana Souza',
    crfa: '3-11387',
    uf: 'SC',
    cityIbgeCode: CONCORDIA,
    specialties: ['LINGUAGEM'],
    ageGroups: ['CRIANCAS'],
    modalities: ['PRESENCIAL'],
    whatsapp: '49999990000',
    includeFamilyPage: true,
  }) as Parameters<Profiles['saveProfile']>[1];

async function publishedProfile(username: string) {
  const user = await makeUser();
  await profiles.saveProfile(user.id, profileInput(username));
  await profiles.publishProfile(user.id);
  return user;
}

const clinicInput = (handle: string) =>
  ({
    name: 'Clínica Teste',
    handle,
    cnpj: '11222333000181',
    showCnpj: false,
    cep: '89700000',
    street: 'Rua Dr. Maruri',
    number: '1200',
    neighborhood: 'Centro',
    uf: 'SC',
    cityIbgeCode: CONCORDIA,
    whatsapp: '49999991234',
  }) as Parameters<Clinics['saveClinic']>[1];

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
  await prisma.clinic.deleteMany({ where: { ownerId: { in: ids } } });
  await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

const clicksOf = (handle: string) =>
  prisma.publicLinkClickDaily.findMany({
    where: { handle },
    orderBy: [{ day: 'asc' }, { source: 'asc' }],
  });

describe('short link (real DB)', () => {
  beforeAll(async () => {
    links = await import('@/lib/public-profile/shortLinkService');
    clinics = await import('@/lib/clinics/service');
    profiles = await import('@/lib/public-profile/service');
  });
  beforeEach(cleanup);
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  describe('isHandleLinkLive (R1, D3)', () => {
    it('should follow the profile page rule: published and subscribed', async () => {
      const user = await publishedProfile('sl.ana');
      expect(await links.isHandleLinkLive('sl.ana')).toBe(true);

      await profiles.unpublishProfile(user.id);
      expect(await links.isHandleLinkLive('sl.ana')).toBe(false);

      await profiles.publishProfile(user.id);
      await prisma.publicProfile.update({
        where: { userId: user.id },
        data: { moderationBlocked: true },
      });
      expect(await links.isHandleLinkLive('sl.ana')).toBe(false);

      await prisma.publicProfile.update({
        where: { userId: user.id },
        data: { moderationBlocked: false },
      });
      await prisma.subscription.update({
        where: { userId: user.id },
        data: { currentPeriodEnd: new Date(Date.now() - DAY) },
      });
      expect(await links.isHandleLinkLive('sl.ana')).toBe(false);
    });

    it('should follow the clinic page rule and the clinics flag', async () => {
      const owner = await makeUser();
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('sl.clinica')
      );
      expect(await links.isHandleLinkLive('sl.clinica')).toBe(false); // draft

      await clinics.submitClinic(owner.id);
      expect(await links.isHandleLinkLive('sl.clinica')).toBe(false); // pending
      await clinics.moderateClinic(clinic.id, { action: 'approve' });
      expect(await links.isHandleLinkLive('sl.clinica')).toBe(true);

      process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'false';
      try {
        expect(await links.isHandleLinkLive('sl.clinica')).toBe(false);
      } finally {
        process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
      }

      await clinics.moderateClinic(clinic.id, { action: 'suspend' });
      expect(await links.isHandleLinkLive('sl.clinica')).toBe(false);
    });

    it('should be false for unknown and invalid handles and with the profile flag off', async () => {
      await publishedProfile('sl.flag');
      expect(await links.isHandleLinkLive('sl.ninguem')).toBe(false);
      expect(await links.isHandleLinkLive('../etc')).toBe(false);
      process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'false';
      try {
        expect(await links.isHandleLinkLive('sl.flag')).toBe(false);
      } finally {
        process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
      }
    });

    it('should stop the old handle and serve the new one at once after a rename', async () => {
      const user = await publishedProfile('sl.antigo');
      await profiles.saveProfile(user.id, profileInput('sl.novo'));
      expect(await links.isHandleLinkLive('sl.antigo')).toBe(false);
      expect(await links.isHandleLinkLive('sl.novo')).toBe(true);
    });
  });

  describe('recordHandleClick and stats (R3, R5)', () => {
    it('should add up clicks per São Paulo day and source, including concurrent first clicks', async () => {
      await publishedProfile('sl.conta');
      // 01:00 UTC on the 25th is still the 24th in São Paulo.
      const late = new Date('2026-12-25T01:00:00Z');
      await Promise.all(
        Array.from({ length: 8 }, () =>
          links.recordHandleClick('sl.conta', 'instagram', late)
        )
      );
      await links.recordHandleClick('sl.conta', '', late);
      await links.recordHandleClick(
        'sl.conta',
        'instagram',
        new Date('2026-12-25T12:00:00Z')
      );

      const rows = await clicksOf('sl.conta');
      expect(
        rows.map((r) => [r.day.toISOString().slice(0, 10), r.source, r.count])
      ).toEqual([
        ['2026-12-24', '', 1],
        ['2026-12-24', 'instagram', 8],
        ['2026-12-25', 'instagram', 1],
      ]);
    });

    it('should never throw, even for a handle that no longer exists', async () => {
      await expect(
        links.recordHandleClick('sl.sumiu', '', new Date())
      ).resolves.toBeUndefined();
      expect(await clicksOf('sl.sumiu')).toHaveLength(0);
    });

    it('should report the last 30 days with every day, and the top 5 sources', async () => {
      await publishedProfile('sl.stats');
      const now = new Date('2026-12-25T15:00:00Z');
      const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);
      for (const [source, times] of [
        ['instagram', 5],
        ['', 4],
        ['whatsapp', 3],
        ['google.com', 2],
        ['facebook.com', 2],
        ['bing.com', 1],
      ] as const) {
        for (let i = 0; i < times; i++) {
          await links.recordHandleClick('sl.stats', source, at(i));
        }
      }
      await links.recordHandleClick('sl.stats', 'instagram', at(29)); // first day
      await links.recordHandleClick('sl.stats', 'instagram', at(30)); // outside

      const stats = await links.getHandleClickStats('sl.stats', now);
      expect(stats.porDia).toHaveLength(30);
      expect(stats.porDia[0].dia).toBe('2026-11-26');
      expect(stats.porDia[29]).toEqual({ dia: '2026-12-25', cliques: 6 });
      expect(stats.porDia[0].cliques).toBe(1);
      expect(stats.total).toBe(18);
      expect(stats.origens).toEqual([
        { origem: 'instagram', cliques: 6 },
        { origem: '', cliques: 4 },
        { origem: 'whatsapp', cliques: 3 },
        { origem: 'facebook.com', cliques: 2 },
        { origem: 'google.com', cliques: 2 },
      ]);
    });

    it('should keep the stats of each handle apart (profile and clinic)', async () => {
      await publishedProfile('sl.perfil');
      const owner = await makeUser();
      await clinics.saveClinic(owner.id, clinicInput('sl.clinica2'));
      await links.recordHandleClick('sl.perfil', '', new Date());
      await links.recordHandleClick('sl.clinica2', '', new Date());
      await links.recordHandleClick('sl.clinica2', '', new Date());
      expect((await links.getHandleClickStats('sl.perfil')).total).toBe(1);
      expect((await links.getHandleClickStats('sl.clinica2')).total).toBe(2);
    });
  });

  describe('cascades (R3)', () => {
    it('should drop the clicks of the old handle when the profile handle changes', async () => {
      const user = await publishedProfile('sl.troca');
      await links.recordHandleClick('sl.troca', '', new Date());
      expect(await clicksOf('sl.troca')).toHaveLength(1);
      await profiles.saveProfile(user.id, profileInput('sl.trocado'));
      expect(await clicksOf('sl.troca')).toHaveLength(0);
    });

    it('should drop the clicks when the profile, the clinic or the account is deleted', async () => {
      const a = await publishedProfile('sl.perfil.del');
      await links.recordHandleClick('sl.perfil.del', '', new Date());
      await prisma.publicProfile.delete({ where: { userId: a.id } });
      expect(await clicksOf('sl.perfil.del')).toHaveLength(0);

      const owner = await makeUser();
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('sl.clinica.del')
      );
      await links.recordHandleClick('sl.clinica.del', '', new Date());
      await prisma.clinic.delete({ where: { id: clinic.id } });
      expect(await clicksOf('sl.clinica.del')).toHaveLength(0);

      const b = await publishedProfile('sl.conta.del');
      await links.recordHandleClick('sl.conta.del', '', new Date());
      await prisma.consentAuditLog.deleteMany({
        where: { consentRecord: { userId: b.id } },
      });
      await prisma.consentRecord.deleteMany({ where: { userId: b.id } });
      await prisma.subscription.deleteMany({ where: { userId: b.id } });
      await prisma.user.delete({ where: { id: b.id } });
      expect(await clicksOf('sl.conta.del')).toHaveLength(0);
    });
  });
});
