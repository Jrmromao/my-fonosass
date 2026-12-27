/**
 * Clínicas against a real Postgres (yarn test:db), docs/specs/clinicas:
 * shared /@ namespace (R1, D2), approval (R2), invitations and linking by
 * confirmed e-mail (R3, D4), seats (R4a), access by seat (R4b), who pays and
 * the grace period (R4c), the "quer continuar?" question and the daily job
 * (R4d), public pages (R5, R7, R8) and erasure (R10).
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
const mockEmail = {
  sendClinicRoleChanged: jest.fn(async (_i: unknown) => undefined),
  sendClinicInvite: jest.fn(async (_i: { inviteUrl: string }) => undefined),
  sendClinicBillingRequest: jest.fn(async (_i: unknown) => undefined),
  sendClinicContinuationQuestion: jest.fn(
    async (_i: { kind: string; reason: string; canKeepOwn: boolean }) =>
      undefined
  ),
  sendClinicAccessEnded: jest.fn(async (_i: unknown) => undefined),
  sendClinicPaymentResumed: jest.fn(async (_i: unknown) => undefined),
  sendClinicInviteAccepted: jest.fn(
    async (_i: {
      to: string;
      memberName: string;
      result: string;
      ownSubscriptionEndsAt: Date | null;
    }) => undefined
  ),
};
jest.mock('@/services/emailService', () => ({ EmailService: mockEmail }));
const mockStripeUpdate = jest.fn(
  async (_id: string, _p: { cancel_at_period_end: boolean }) => ({})
);
const mockStripeRetrieve = jest.fn(async (_id: string) => ({
  status: 'active',
  cancel_at_period_end: false,
  cancel_at: null as number | null,
}));
const mockStripeCancel = jest.fn(async (_id: string) => ({}));
const mockStripeVoid = jest.fn(async (_id: string) => ({}));
jest.mock('@/lib/stripe', () => ({
  stripe: {
    subscriptions: {
      update: (id: string, p: { cancel_at_period_end: boolean }) =>
        mockStripeUpdate(id, p),
      retrieve: (id: string) => mockStripeRetrieve(id),
      cancel: (id: string) => mockStripeCancel(id),
    },
    invoices: {
      list: async () => ({ data: [{ id: 'in_open' }] }),
      voidInvoice: (id: string) => mockStripeVoid(id),
    },
  },
}));

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

type Clinics = typeof import('@/lib/clinics/service');
type Team = typeof import('@/lib/clinics/team');
type Life = typeof import('@/lib/clinics/lifecycle');
type Profiles = typeof import('@/lib/public-profile/service');
let clinics: Clinics;
let team: Team;
let life: Life;
let profiles: Profiles;
let hasAccess: (id: string) => Promise<boolean>;

const PREFIX = 'cl_docker_';
const CONCORDIA = 4204301;
const DAY = 86_400_000;

let seq = 0;
async function makeUser(
  opts: {
    sub?: {
      status?: 'ACTIVE' | 'INACTIVE';
      end?: Date | null;
      paymentId?: string;
    } | null;
    email?: string;
  } = {}
) {
  seq += 1;
  const email = opts.email ?? `${PREFIX}${seq}_${Date.now()}@example.com`;
  const user = await prisma.user.create({
    data: {
      clerkUserId: `${PREFIX}${seq}_${Date.now()}`,
      email,
      fullName: `Fono ${seq}`,
    },
  });
  if (opts.sub !== null) {
    const sub = opts.sub ?? {};
    await prisma.subscription.create({
      data: {
        userId: user.id,
        tier: 'PRO',
        status: sub.status ?? 'ACTIVE',
        paymentId: sub.paymentId ?? null,
        currentPeriodEnd:
          sub.end === undefined ? new Date(Date.now() + 30 * DAY) : sub.end,
      },
    });
  }
  return { id: user.id, email };
}

function clinicInput(handle: string) {
  return {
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
  } as Parameters<Clinics['saveClinic']>[1];
}

async function approvedClinic(handle = `clinica.${seq + 1}`) {
  const owner = await makeUser();
  const { clinic } = await clinics.saveClinic(owner.id, clinicInput(handle));
  await clinics.submitClinic(owner.id);
  await clinics.moderateClinic(clinic.id, { action: 'approve' });
  return { owner, clinicId: clinic.id };
}

async function makeProfile(userId: string, username: string) {
  const { profile } = await profiles.saveProfile(userId, {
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
  } as Parameters<Profiles['saveProfile']>[1]);
  await profiles.publishProfile(userId);
  return profile;
}

/** Invite + accept as the professional (e-mail matches). */
async function join(
  ownerId: string,
  pro: { id: string; email: string },
  billing: 'CLINIC' | 'SELF' = 'CLINIC',
  confirmOwnCancel = false
) {
  const { id } = await team.createInvite(ownerId, pro.email, billing);
  await team.acceptInvite({
    userId: pro.id,
    verifiedEmail: pro.email,
    memberId: id,
    confirmOwnCancel,
  });
  return id;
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
  await prisma.clinic.deleteMany({ where: { ownerId: { in: ids } } });
  await prisma.accountEvent.deleteMany({
    where: { OR: [{ userId: { in: ids } }, { dedupeKey: 'evt_1:x' }] },
  });
  await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

describe('clínicas (real DB)', () => {
  beforeAll(async () => {
    clinics = await import('@/lib/clinics/service');
    team = await import('@/lib/clinics/team');
    life = await import('@/lib/clinics/lifecycle');
    profiles = await import('@/lib/public-profile/service');
    hasAccess = (await import('@/lib/access')).hasActiveSubscription;
  });
  beforeEach(async () => {
    await cleanup();
    jest.clearAllMocks();
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  describe('shared /@ namespace (R1, D2)', () => {
    it('should refuse a clinic handle used by a profile and the reverse', async () => {
      const pro = await makeUser();
      await makeProfile(pro.id, 'ana.souza');
      const owner = await makeUser();
      await expect(
        clinics.saveClinic(owner.id, clinicInput('ana.souza'))
      ).rejects.toMatchObject({ status: 409 });

      await clinics.saveClinic(owner.id, clinicInput('clinica.fala'));
      const other = await makeUser();
      await expect(makeProfile(other.id, 'clinica.fala')).rejects.toMatchObject(
        {
          status: 409,
        }
      );
      expect(await profiles.isUsernameAvailable(other.id, 'clinica.fala')).toBe(
        false
      );
      expect(
        await clinics.isClinicHandleAvailable(owner.id, 'clinica.fala')
      ).toBe(true);
    });

    it('should let only one of two parallel saves take the same handle', async () => {
      const a = await makeUser();
      const b = await makeUser();
      const results = await Promise.allSettled([
        clinics.saveClinic(a.id, clinicInput('mesmo.nome')),
        makeProfile(b.id, 'mesmo.nome'),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(
        await prisma.publicHandle.count({ where: { handle: 'mesmo.nome' } })
      ).toBe(1);
    });

    it('should move the handle row on rename and free the old one', async () => {
      const owner = await makeUser();
      await clinics.saveClinic(owner.id, clinicInput('nome.antigo'));
      const { previousHandle } = await clinics.saveClinic(
        owner.id,
        clinicInput('nome.novo')
      );
      expect(previousHandle).toBe('nome.antigo');
      expect(
        await prisma.publicHandle.findUnique({
          where: { handle: 'nome.antigo' },
        })
      ).toBeNull();
      expect(
        (
          await prisma.publicHandle.findUnique({
            where: { handle: 'nome.novo' },
          })
        )?.kind
      ).toBe('CLINIC');
    });

    it('should refuse a handle row with no owner or two owners (CHECK)', async () => {
      await expect(
        prisma.publicHandle.create({
          data: { handle: 'sem.dono', kind: 'PROFILE' },
        })
      ).rejects.toThrow();
    });
  });

  describe('approval (R2)', () => {
    it('should go draft -> pending -> approved, flag sensitive edits and block a suspended resubmit', async () => {
      const owner = await makeUser();
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('clinica.ok')
      );
      expect(clinic.status).toBe('DRAFT');
      expect(await clinics.isClinicVisible(clinic.id)).toBe(false);

      expect((await clinics.submitClinic(owner.id)).status).toBe(
        'PENDING_REVIEW'
      );
      expect(
        await prisma.consentRecord.count({
          where: {
            userId: owner.id,
            consentType: 'CLINIC_PAGE',
            granted: true,
          },
        })
      ).toBe(1);
      await expect(clinics.submitClinic(owner.id)).rejects.toMatchObject({
        status: 409,
      });

      await clinics.moderateClinic(clinic.id, { action: 'approve' });
      expect(await clinics.isClinicVisible(clinic.id)).toBe(true);

      const hoursOnly = { ...clinicInput('clinica.ok'), hours: 'Seg. a sex.' };
      expect(
        (await clinics.saveClinic(owner.id, hoursOnly)).clinic.needsReview
      ).toBe(false);
      const renamed = { ...hoursOnly, name: 'Outro Nome' };
      const { clinic: flagged } = await clinics.saveClinic(owner.id, renamed);
      expect(flagged.needsReview).toBe(true);
      expect(await clinics.isClinicVisible(clinic.id)).toBe(true); // stays live

      await clinics.moderateClinic(clinic.id, { action: 'suspend' });
      expect(await clinics.isClinicVisible(clinic.id)).toBe(false);
      await expect(clinics.submitClinic(owner.id)).rejects.toMatchObject({
        status: 403,
      });
    });

    it('should keep the rejection reason and allow resubmitting', async () => {
      const owner = await makeUser();
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('clinica.rej')
      );
      await clinics.submitClinic(owner.id);
      const { clinic: rejected } = await clinics.moderateClinic(clinic.id, {
        action: 'reject',
        reason: 'CNPJ não confere',
      });
      expect(rejected).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'CNPJ não confere',
      });
      expect((await clinics.submitClinic(owner.id)).status).toBe(
        'PENDING_REVIEW'
      );
    });

    it('should hide the clinic when the owner subscription is no longer active', async () => {
      const { owner, clinicId } = await approvedClinic('clinica.vencida');
      await prisma.subscription.update({
        where: { userId: owner.id },
        data: { currentPeriodEnd: new Date(Date.now() - 1000) },
      });
      expect(await clinics.isClinicVisible(clinicId)).toBe(false);
    });
  });

  describe('appearance (docs/specs/clinica-site)', () => {
    it('should start existing clinics with the default look', async () => {
      const owner = await makeUser();
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('clinica.padrao')
      );
      expect(clinic).toMatchObject({
        theme: 'PADRAO',
        services: [],
        coverKey: null,
      });
    });

    it('should save theme and services without asking for review again', async () => {
      const { owner, clinicId } = await approvedClinic('clinica.tema');
      const { clinic } = await clinics.saveClinic(owner.id, {
        ...clinicInput('clinica.tema'),
        theme: 'OCEANO',
        services: ['TEA', 'FALA'],
      });
      expect(clinic).toMatchObject({
        theme: 'OCEANO',
        services: ['FALA', 'TEA'], // catalogue order
        needsReview: false,
        status: 'APPROVED',
      });
      const page = await clinics.getVisibleClinicByHandle('clinica.tema');
      expect(page).toMatchObject({
        theme: 'OCEANO',
        services: ['FALA', 'TEA'],
      });
      // Name changes still go to review.
      const { clinic: renamed } = await clinics.saveClinic(owner.id, {
        ...clinicInput('clinica.tema'),
        name: 'Outro Nome',
      });
      expect(renamed.needsReview).toBe(true);
      expect(await clinics.isClinicVisible(clinicId)).toBe(true);
    });

    it('should serve the cover only while the clinic is visible, and replace it on upload', async () => {
      const sharp = (await import('sharp')).default;
      const image = await sharp({
        create: { width: 800, height: 400, channels: 3, background: '#224466' },
      })
        .png()
        .toBuffer();
      const { owner, clinicId } = await approvedClinic('clinica.capa');
      const first = await clinics.setCover(owner.id, image);
      expect(first.coverKey).toMatch(/^clinics\/.+\/cover-.+\.webp$/);
      expect(await clinics.getVisibleCoverKey('clinica.capa')).toBe(
        first.coverKey
      );
      const second = await clinics.setCover(owner.id, image);
      expect(second.coverKey).not.toBe(first.coverKey);
      expect(
        (await clinics.getVisibleClinicByHandle('clinica.capa'))?.coverUrl
      ).toMatch(/^\/api\/clinicas\/capa\/clinica\.capa\?v=/);

      await clinics.moderateClinic(clinicId, { action: 'suspend' });
      expect(await clinics.getVisibleCoverKey('clinica.capa')).toBeNull();
      await clinics.moderateClinic(clinicId, { action: 'unsuspend' });
      expect((await clinics.removeCover(owner.id))?.coverKey).toBeNull();
      expect(await clinics.getVisibleCoverKey('clinica.capa')).toBeNull();
    });
  });

  describe('Sobre tab (docs/specs/clinica-site, R6)', () => {
    it('should save the about fields without review and show them on the page', async () => {
      const { owner } = await approvedClinic('clinica.sobre');
      const { clinic } = await clinics.saveClinic(owner.id, {
        ...clinicInput('clinica.sobre'),
        story: 'Começamos em 2015.',
        foundedYear: 2015,
        techLeadName: 'Ana Souza',
        techLeadCrfa: '3-11387',
        techLeadAuthorized: true,
        amenities: ['ONLINE', 'ACESSIVEL'],
        ageGroups: ['ADULTOS', 'CRIANCAS'],
      });
      expect(clinic.needsReview).toBe(false);
      expect(clinic.techLeadDeclaredAt).toBeInstanceOf(Date);
      // Same person: the first declaration date stays. Removed: cleared.
      const again = await clinics.saveClinic(owner.id, {
        ...clinicInput('clinica.sobre'),
        story: 'Começamos em 2015.',
        foundedYear: 2015,
        techLeadName: 'Ana Souza',
        techLeadCrfa: '3-11387',
        techLeadAuthorized: true,
        amenities: ['ONLINE', 'ACESSIVEL'],
        ageGroups: ['ADULTOS', 'CRIANCAS'],
      });
      expect(again.clinic.techLeadDeclaredAt).toEqual(
        clinic.techLeadDeclaredAt
      );
      const page = await clinics.getVisibleClinicByHandle('clinica.sobre');
      expect(page).toMatchObject({
        story: 'Começamos em 2015.',
        foundedYear: 2015,
        techLead: { name: 'Ana Souza', crfa: '3-11387' },
        amenities: ['ACESSIVEL', 'ONLINE'], // list order
        ageGroups: ['CRIANCAS', 'ADULTOS'], // list order, no review
        photos: [],
      });
    });

    it('should keep at most 4 photos, even with uploads at the same time, and serve them only while visible', async () => {
      const sharp = (await import('sharp')).default;
      const image = await sharp({
        create: { width: 300, height: 200, channels: 3, background: '#446688' },
      })
        .png()
        .toBuffer();
      const { owner, clinicId } = await approvedClinic('clinica.fotos');
      await clinics.addSpacePhoto(owner.id, image);
      const results = await Promise.allSettled(
        [1, 2, 3, 4].map(() => clinics.addSpacePhoto(owner.id, image))
      );
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
      const row = await prisma.clinic.findUniqueOrThrow({
        where: { id: clinicId },
      });
      expect(row.photoKeys).toHaveLength(4);
      await expect(
        clinics.addSpacePhoto(owner.id, image)
      ).rejects.toMatchObject({
        status: 422,
      });

      const page = await clinics.getVisibleClinicByHandle('clinica.fotos');
      const first = page!.photos[0];
      expect(first.url).toBe(`/api/clinicas/fotos/clinica.fotos/${first.id}`);
      expect(
        await clinics.getVisibleSpacePhotoKey('clinica.fotos', first.id)
      ).toBe(row.photoKeys[0]);
      expect(
        await clinics.getPreviewImageKey(clinicId, `foto-${first.id}`)
      ).toBe(row.photoKeys[0]);

      await clinics.removeSpacePhoto(owner.id, first.id);
      expect(
        (await prisma.clinic.findUniqueOrThrow({ where: { id: clinicId } }))
          .photoKeys
      ).toHaveLength(3);
      await expect(
        clinics.removeSpacePhoto(owner.id, first.id)
      ).rejects.toMatchObject({
        status: 404,
      });

      const second = (await clinics.getVisibleClinicByHandle('clinica.fotos'))!
        .photos[0];

      // Reorder: exactly the current photos, in any order.
      const ids = (await clinics.getVisibleClinicByHandle(
        'clinica.fotos'
      ))!.photos.map((p) => p.id);
      const reversed = [...ids].reverse();
      await clinics.reorderSpacePhotos(owner.id, reversed);
      expect(
        (await clinics.getVisibleClinicByHandle('clinica.fotos'))!.photos.map(
          (p) => p.id
        )
      ).toEqual(reversed);
      await expect(
        clinics.reorderSpacePhotos(owner.id, reversed.slice(1))
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        clinics.reorderSpacePhotos(owner.id, [
          ...reversed.slice(1),
          first.id, // removed above
        ])
      ).rejects.toMatchObject({ status: 409 });
      expect(
        (await prisma.clinic.findUniqueOrThrow({ where: { id: clinicId } }))
          .photoKeys
      ).toHaveLength(3);

      await clinics.moderateClinic(clinicId, { action: 'suspend' });
      expect(
        await clinics.getVisibleSpacePhotoKey('clinica.fotos', second.id)
      ).toBeNull();
    });
  });

  describe("an admin's own clinic (R13)", () => {
    it('should show and cover its seats without a subscription, and never start a grace period', async () => {
      const owner = await makeUser({ sub: null });
      await prisma.user.update({
        where: { id: owner.id },
        data: { role: 'ADMIN' },
      });
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('clinica.propria')
      );
      await clinics.submitClinic(owner.id);
      await clinics.moderateClinic(clinic.id, { action: 'approve' });
      expect(
        await clinics.getVisibleClinicByHandle('clinica.propria')
      ).not.toBeNull();

      const pro = await makeUser({ sub: null });
      await join(owner.id, pro, 'CLINIC');
      await makeProfile(pro.id, 'fono.propria');
      expect(await hasAccess(pro.id)).toBe(true);
      const page = await clinics.getVisibleClinicByHandle('clinica.propria');
      expect(page?.team.map((t) => t.slug)).toEqual(['fono.propria']);

      // Cancelling a subscription of her own changes nothing for the team.
      expect(await life.onOwnerStoppedPaying(owner.id, new Date())).toBe(0);
      expect(mockEmail.sendClinicContinuationQuestion).not.toHaveBeenCalled();
    });

    it('should stop showing when the owner is no longer an admin and does not pay', async () => {
      const owner = await makeUser({ sub: null });
      await prisma.user.update({
        where: { id: owner.id },
        data: { role: 'ADMIN' },
      });
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('clinica.exadmin')
      );
      await clinics.submitClinic(owner.id);
      await clinics.moderateClinic(clinic.id, { action: 'approve' });
      await prisma.user.update({
        where: { id: owner.id },
        data: { role: 'USER' },
      });
      expect(
        await clinics.getVisibleClinicByHandle('clinica.exadmin')
      ).toBeNull();
    });
  });

  describe('preview for the owner and the approver', () => {
    it('should let only the owner and admins preview a clinic, whatever its status', async () => {
      const owner = await makeUser();
      const { clinic } = await clinics.saveClinic(
        owner.id,
        clinicInput('clinica.previa')
      );
      const ownerRow = await prisma.user.findUniqueOrThrow({
        where: { id: owner.id },
      });
      const stranger = await makeUser();
      const strangerRow = await prisma.user.findUniqueOrThrow({
        where: { id: stranger.id },
      });
      const admin = await makeUser();
      const adminRow = await prisma.user.update({
        where: { id: admin.id },
        data: { role: 'ADMIN' },
      });

      expect(
        await clinics.previewAccess(ownerRow.clerkUserId, clinic.id)
      ).toEqual({
        clinicId: clinic.id,
        isOwner: true,
      });
      expect(
        await clinics.previewAccess(adminRow.clerkUserId, clinic.id)
      ).toEqual({
        clinicId: clinic.id,
        isOwner: false,
      });
      expect(
        await clinics.previewAccess(strangerRow.clerkUserId, clinic.id)
      ).toBeNull();
      expect(
        await clinics.previewAccess(ownerRow.clerkUserId, 'naoexiste123')
      ).toBeNull();
    });

    it('should build the draft page with images through the preview route', async () => {
      const sharp = (await import('sharp')).default;
      const image = await sharp({
        create: { width: 400, height: 200, channels: 3, background: '#335577' },
      })
        .png()
        .toBuffer();
      const owner = await makeUser();
      const { clinic } = await clinics.saveClinic(owner.id, {
        ...clinicInput('clinica.rascunho2'),
        theme: 'TERRA',
        services: ['VOZ'],
      });
      await clinics.setLogo(owner.id, image);
      await clinics.setCover(owner.id, image);

      expect(
        await clinics.getVisibleClinicByHandle('clinica.rascunho2')
      ).toBeNull();
      const preview = await clinics.getClinicPreview(clinic.id);
      expect(preview).toMatchObject({ status: 'DRAFT', visible: false });
      expect(preview!.view).toMatchObject({
        theme: 'TERRA',
        services: ['VOZ'],
      });
      expect(preview!.view.logoUrl).toMatch(
        new RegExp(`^/api/previa/clinica/${clinic.id}/logo\\?v=`)
      );
      expect(preview!.view.coverUrl).toMatch(
        new RegExp(`^/api/previa/clinica/${clinic.id}/capa\\?v=`)
      );
      expect(await clinics.getPreviewImageKey(clinic.id, 'capa')).toMatch(
        /cover-/
      );
    });
  });

  describe('invitations and linking (R3, D4)', () => {
    it('should refuse invitations before approval', async () => {
      const owner = await makeUser();
      await clinics.saveClinic(owner.id, clinicInput('clinica.rascunho'));
      await expect(
        team.createInvite(owner.id, 'x@example.com', 'CLINIC')
      ).rejects.toMatchObject({ status: 403 });
    });

    it('should link only when the confirmed e-mail matches, and clear the invited e-mail', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const intruder = await makeUser({ sub: null });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      expect(mockEmail.sendClinicInvite).toHaveBeenCalledTimes(1);

      await expect(
        team.acceptInvite({
          userId: intruder.id,
          verifiedEmail: intruder.email,
          memberId: id,
          confirmOwnCancel: false,
        })
      ).rejects.toMatchObject({ status: 404 });

      const mine = await team.getMyClinics(pro.id, pro.email);
      expect(mine.invites.map((i) => i.id)).toEqual([id]);

      await team.acceptInvite({
        userId: pro.id,
        verifiedEmail: pro.email,
        memberId: id,
        confirmOwnCancel: false,
      });
      const row = await prisma.clinicMember.findUniqueOrThrow({
        where: { id },
      });
      expect(row).toMatchObject({
        status: 'ACTIVE',
        userId: pro.id,
        invitedEmail: null,
        tokenHash: null,
      });
    });

    it('should find an invitation by its link token only while pending', async () => {
      const { owner } = await approvedClinic();
      await team.createInvite(owner.id, 'nova@example.com', 'SELF');
      const url = mockEmail.sendClinicInvite.mock.calls[0][0].inviteUrl;
      const token = url.split('/').pop()!;
      expect(await team.findInviteByToken(token)).toMatchObject({
        billing: 'SELF',
        expired: false,
      });
      expect(await team.findInviteByToken('x'.repeat(43))).toBeNull();
      expect(await team.findInviteByToken('../etc')).toBeNull();
    });

    it('should refuse a second pending invitation and expired acceptance (410)', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      await expect(
        team.createInvite(owner.id, pro.email, 'CLINIC')
      ).rejects.toMatchObject({ status: 409 });
      await prisma.clinicMember.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await expect(
        team.acceptInvite({
          userId: pro.id,
          verifiedEmail: pro.email,
          memberId: id,
          confirmOwnCancel: false,
        })
      ).rejects.toMatchObject({ status: 410 });
    });

    it('should limit invitations to 20 per hour per clinic (429)', async () => {
      const { owner, clinicId } = await approvedClinic();
      await clinics.setSeatLimit(clinicId, 100);
      for (let i = 0; i < 20; i += 1) {
        await team.createInvite(owner.id, `lote${i}@example.com`, 'SELF');
      }
      await expect(
        team.createInvite(owner.id, 'lote20@example.com', 'SELF')
      ).rejects.toMatchObject({ status: 429 });
      // Cancelling invitations does not give the quota back.
      const pending = await prisma.clinicMember.findMany({
        where: { clinicId, status: 'INVITED' },
        select: { id: true },
      });
      for (const m of pending) await team.removeMember(owner.id, m.id);
      await expect(
        team.createInvite(owner.id, 'lote21@example.com', 'SELF')
      ).rejects.toMatchObject({ status: 429 });
    });
  });

  describe('seats (R4a)', () => {
    it('should count "A clínica paga" only, refuse when full and free the seat on removal', async () => {
      const { owner, clinicId } = await approvedClinic();
      await clinics.setSeatLimit(clinicId, 1);
      const { id } = await team.createInvite(
        owner.id,
        'a@example.com',
        'CLINIC'
      );
      await team.createInvite(owner.id, 'b@example.com', 'SELF'); // no seat
      await expect(
        team.createInvite(owner.id, 'c@example.com', 'CLINIC')
      ).rejects.toMatchObject({ status: 422 });
      expect((await team.getTeam(clinicId)).seatsUsed).toBe(1);
      await expect(clinics.setSeatLimit(clinicId, 0)).rejects.toBeDefined();

      await team.removeMember(owner.id, id);
      expect((await team.getTeam(clinicId)).seatsUsed).toBe(0);
      await team.createInvite(owner.id, 'c@example.com', 'CLINIC');
    });

    it('should give out the last seat only once when two invitations race', async () => {
      const { owner, clinicId } = await approvedClinic();
      await clinics.setSeatLimit(clinicId, 1);
      const results = await Promise.allSettled([
        team.createInvite(owner.id, 'r1@example.com', 'CLINIC'),
        team.createInvite(owner.id, 'r2@example.com', 'CLINIC'),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await team.getTeam(clinicId)).seatsUsed).toBe(1);
    });

    it('should allow only one paid seat per professional across clinics', async () => {
      const a = await approvedClinic();
      const b = await approvedClinic();
      const pro = await makeUser({ sub: null });
      await join(a.owner.id, pro, 'CLINIC');
      const { id } = await team.createInvite(b.owner.id, pro.email, 'CLINIC');
      await expect(
        team.acceptInvite({
          userId: pro.id,
          verifiedEmail: pro.email,
          memberId: id,
          confirmOwnCancel: false,
        })
      ).rejects.toMatchObject({ status: 422 });
      const self = await team.createInvite(b.owner.id, `x${pro.email}`, 'SELF');
      expect(self.id).toBeDefined();
    });
  });

  describe('access by seat (R4b) and who pays (R4c)', () => {
    it('should give full access through a paid seat and none through "Só vincular"', async () => {
      const { owner } = await approvedClinic();
      const paid = await makeUser({ sub: null });
      const linked = await makeUser({ sub: null });
      expect(await hasAccess(paid.id)).toBe(false);
      await join(owner.id, paid, 'CLINIC');
      await join(owner.id, linked, 'SELF');
      expect(await hasAccess(paid.id)).toBe(true);
      expect(await hasAccess(linked.id)).toBe(false);
      expect(mockStripeUpdate).not.toHaveBeenCalled();
    });

    it('should show a seat-paid profile publicly and on the clinic team', async () => {
      const { owner } = await approvedClinic('clinica.equipe');
      const pro = await makeUser({ sub: null });
      await join(owner.id, pro, 'CLINIC');
      await makeProfile(pro.id, 'fono.da.vaga');
      expect(
        await profiles.getVisibleProfileBySlug('fono.da.vaga')
      ).not.toBeNull();
      const page = await clinics.getVisibleClinicByHandle('clinica.equipe');
      expect(page?.team.map((t) => t.slug)).toEqual(['fono.da.vaga']);
      // Details for the team popup, as labels.
      expect(page?.team[0]).toMatchObject({
        allSpecialties: ['Linguagem'],
        ageGroups: ['Crianças'],
        modalities: ['Presencial'],
      });
      expect(page?.cnpj).toBeNull(); // hidden unless showCnpj
      expect(await clinics.listClinicsOfProfessional(pro.id)).toEqual([
        { handle: 'clinica.equipe', name: 'Clínica Teste' },
      ]);
      expect(
        (await clinics.listCityClinics('SC', CONCORDIA)).map((c) => c.handle)
      ).toEqual(['clinica.equipe']);
      // "Atende em" on her profile (R7).
      expect(await clinics.listClinicsOfProfileSlug('fono.da.vaga')).toEqual([
        { handle: 'clinica.equipe', name: 'Clínica Teste' },
      ]);
    });

    it('should require explicit consent before cancelling an own Stripe subscription, then schedule it', async () => {
      const { owner } = await approvedClinic();
      const end = new Date(Date.now() + 20 * DAY);
      const pro = await makeUser({ sub: { paymentId: 'sub_own_1', end } });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');

      const mine = await team.getMyClinics(pro.id, pro.email);
      expect(mine.invites[0].ownSubscriptionEndsAt).toBe(end.toISOString());

      await expect(
        team.acceptInvite({
          userId: pro.id,
          verifiedEmail: pro.email,
          memberId: id,
          confirmOwnCancel: false,
        })
      ).rejects.toMatchObject({ status: 400 });
      expect(mockStripeUpdate).not.toHaveBeenCalled();

      const result = await team.acceptInvite({
        userId: pro.id,
        verifiedEmail: pro.email,
        memberId: id,
        confirmOwnCancel: true,
      });
      expect(result.ownCancelScheduled).toBe(true);
      expect(mockStripeUpdate).toHaveBeenCalledWith('sub_own_1', {
        cancel_at_period_end: true,
      });
      expect(
        (await prisma.clinicMember.findUniqueOrThrow({ where: { id } }))
          .ownCancelScheduled
      ).toBe(true);
    });

    it('should let her join a paid invitation keeping her own subscription (no Stripe, no seat)', async () => {
      const { owner, clinicId } = await approvedClinic();
      await clinics.setSeatLimit(clinicId, 1);
      const pro = await makeUser({ sub: { paymentId: 'sub_keep_own' } });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      expect((await team.getTeam(clinicId)).seatsUsed).toBe(1); // reserved

      const result = await team.acceptInvite({
        userId: pro.id,
        verifiedEmail: pro.email,
        memberId: id,
        confirmOwnCancel: false,
        keepOwn: true,
      });
      expect(result).toMatchObject({
        result: 'self',
        ownCancelScheduled: false,
      });
      expect(mockStripeUpdate).not.toHaveBeenCalled();
      const row = await prisma.clinicMember.findUniqueOrThrow({
        where: { id },
      });
      expect(row).toMatchObject({ status: 'ACTIVE', billing: 'SELF' });
      expect((await team.getTeam(clinicId)).seatsUsed).toBe(0); // seat freed
      expect(mockEmail.sendClinicInviteAccepted).toHaveBeenCalledWith(
        expect.objectContaining({ to: owner.email, result: 'self' })
      );
    });

    it('should tell the owner, only after she accepts, when her own subscription runs first', async () => {
      const { owner, clinicId } = await approvedClinic();
      const end = new Date(Date.now() + 20 * DAY);
      const pro = await makeUser({ sub: { paymentId: 'sub_runs_first', end } });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      // Before accepting, the team shows only the typed e-mail.
      const before = (await team.getTeam(clinicId)).members[0];
      expect(before).toMatchObject({
        status: 'INVITED',
        ownSubscriptionEndsAt: null,
        name: null,
      });
      expect(mockEmail.sendClinicInviteAccepted).not.toHaveBeenCalled();

      await team.acceptInvite({
        userId: pro.id,
        verifiedEmail: pro.email,
        memberId: id,
        confirmOwnCancel: true,
      });
      const after = (await team.getTeam(clinicId)).members[0];
      expect(after.ownSubscriptionEndsAt).toBe(end.toISOString());
      expect(after.acceptedAt).not.toBeNull();
      expect(mockEmail.sendClinicInviteAccepted).toHaveBeenCalledWith(
        expect.objectContaining({
          result: 'paid_after_own',
          ownSubscriptionEndsAt: end,
        })
      );
    });

    it('should not touch Stripe for test subscriptions or already-cancelled ones', async () => {
      const { owner } = await approvedClinic();
      const testSub = await makeUser({ sub: {} }); // no paymentId
      await join(owner.id, testSub, 'CLINIC');
      mockStripeRetrieve.mockResolvedValueOnce({
        status: 'active',
        cancel_at_period_end: true,
        cancel_at: null,
      });
      const cancelled = await makeUser({ sub: { paymentId: 'sub_already' } });
      await join(owner.id, cancelled, 'CLINIC');
      expect(mockStripeUpdate).not.toHaveBeenCalled();
    });

    const accept = (
      pro: { id: string; email: string },
      memberId: string,
      confirmOwnCancel = true
    ) =>
      team.acceptInvite({
        userId: pro.id,
        verifiedEmail: pro.email,
        memberId,
        confirmOwnCancel,
      });
    const row = (id: string) =>
      prisma.clinicMember.findUniqueOrThrow({ where: { id } });

    it('should refuse a paid seat when the clinic is not paid up, without touching her subscription', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: { paymentId: 'sub_hers' } });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      await prisma.subscription.update({
        where: { userId: owner.id },
        data: { status: 'INACTIVE' },
      });

      await expect(accept(pro, id)).rejects.toMatchObject({ status: 409 });
      expect(mockStripeUpdate).not.toHaveBeenCalled();
      expect((await row(id)).status).toBe('INVITED');
    });

    it('should refuse a paid seat when the clinic subscription is set to end', async () => {
      const { owner } = await approvedClinic();
      await prisma.subscription.update({
        where: { userId: owner.id },
        data: { paymentId: 'sub_owner' },
      });
      const pro = await makeUser({ sub: null });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      mockStripeRetrieve.mockResolvedValueOnce({
        status: 'active',
        cancel_at_period_end: true,
        cancel_at: null,
      });

      await expect(accept(pro, id)).rejects.toMatchObject({ status: 409 });
    });

    it('should cancel an overdue subscription now and void the unpaid invoice, only with consent', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: { paymentId: 'sub_late' } });
      await prisma.subscription.update({
        where: { userId: pro.id },
        data: { status: 'PAST_DUE' },
      });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      const overdue = {
        status: 'past_due',
        cancel_at_period_end: false,
        cancel_at: null,
      };
      mockStripeRetrieve.mockResolvedValueOnce(overdue);
      mockStripeRetrieve.mockResolvedValueOnce(overdue);

      const mine = await team.getMyClinics(pro.id, pro.email);
      expect(mine.invites[0].ownSubscriptionOverdue).toBe(true);
      await expect(accept(pro, id, false)).rejects.toMatchObject({
        status: 400,
      });
      expect(mockStripeCancel).not.toHaveBeenCalled();

      await accept(pro, id);
      expect(mockStripeCancel).toHaveBeenCalledWith('sub_late');
      expect(mockStripeVoid).toHaveBeenCalledWith('in_open');
      expect(mockStripeUpdate).not.toHaveBeenCalled();
      expect((await row(id)).status).toBe('ACTIVE');
    });

    it('should keep the grace period of a former member who is invited again', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const id = await join(owner.id, pro);
      await team.removeMember(owner.id, id);
      const until = (await row(id)).accessUntil;
      expect(until).not.toBeNull();

      await team.createInvite(owner.id, pro.email, 'CLINIC');
      expect((await row(id)).accessUntil).toEqual(until);
      expect(await hasAccess(pro.id)).toBe(true);
      expect(
        (await team.getMyClinics(pro.id, pro.email)).clinics[0]
      ).toMatchObject({ status: 'ENDED' });

      // Declining the new invitation returns her to the earlier state.
      await team.declineInvite({
        userId: pro.id,
        verifiedEmail: pro.email,
        memberId: id,
      });
      expect(await row(id)).toMatchObject({
        status: 'ENDED',
        accessUntil: until,
      });

      // So does letting it expire.
      await team.createInvite(owner.id, pro.email, 'CLINIC');
      await prisma.clinicMember.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - DAY) },
      });
      await life.runClinicAccessJob();
      expect((await row(id)).status).toBe('ENDED');
      expect(await hasAccess(pro.id)).toBe(true);
    });

    it('should keep the grace period when "Só vincular" is followed by removal', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const id = await join(owner.id, pro);
      await team.changeBilling(owner.id, id, 'SELF');
      await team.removeMember(owner.id, id);

      expect((await row(id)).status).toBe('ENDED');
      expect(await hasAccess(pro.id)).toBe(true);
    });

    it('should never give the clinic owner a paid seat, so her subscription is not cancelled', async () => {
      const { owner } = await approvedClinic();
      await prisma.subscription.update({
        where: { userId: owner.id },
        data: { paymentId: 'sub_owner_self' },
      });
      await expect(
        team.createInvite(owner.id, owner.email, 'CLINIC')
      ).rejects.toMatchObject({ status: 422 });

      // Joining her own team as "Só vincular" still works.
      const id = await join(owner.id, owner, 'SELF');
      await expect(
        team.changeBilling(owner.id, id, 'CLINIC')
      ).rejects.toMatchObject({ status: 422 });

      // Nor through a request that was already waiting.
      await prisma.clinicMember.update({
        where: { id },
        data: { pendingBilling: 'CLINIC' },
      });
      await expect(accept(owner, id)).rejects.toMatchObject({ status: 422 });
      expect(mockStripeUpdate).not.toHaveBeenCalled();
    });

    it('should promote and demote, only by the responsible, one clinic per account', async () => {
      const first = await approvedClinic();
      const second = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const a = await join(first.owner.id, pro, 'SELF');
      const b = await join(second.owner.id, pro, 'SELF');

      await team.setMemberRole(first.owner.id, a, 'ADMIN');
      expect(mockEmail.sendClinicRoleChanged).toHaveBeenCalledTimes(1);
      // She cannot be demoted or promoted by herself, nor run a second one.
      await expect(
        team.setMemberRole(pro.id, a, 'PROFESSIONAL')
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        team.setMemberRole(second.owner.id, b, 'ADMIN')
      ).rejects.toMatchObject({ status: 422 });
      await expect(clinics.submitClinic(pro.id)).rejects.toMatchObject({
        status: 403,
      });

      await team.setMemberRole(first.owner.id, a, 'PROFESSIONAL');
      await expect(team.removeMember(pro.id, a)).rejects.toMatchObject({
        status: 404,
      });
      const types = (
        await prisma.accountEvent.findMany({ where: { userId: pro.id } })
      ).map((e) => e.type);
      expect(types).toEqual(
        expect.arrayContaining(['role_granted', 'role_removed'])
      );
    });

    it('should refuse every responsible-only action to a professional and a stranger', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const memberId = await join(owner.id, pro);
      const stranger = await makeUser();
      const before = await prisma.clinic.findUniqueOrThrow({
        where: { id: clinicId },
      });
      const { requireClinic } = await import('@/lib/clinics/permissions');

      for (const userId of [pro.id, stranger.id, '']) {
        for (const action of ['view', 'edit', 'team', 'history'] as const) {
          await expect(requireClinic(userId, action)).rejects.toMatchObject({
            status: 404,
          });
        }
        const attempts = [
          () => clinics.submitClinic(userId),
          () => clinics.unpublishClinic(userId),
          () => team.createInvite(userId, 'x@example.com', 'SELF'),
          () => team.removeMember(userId, memberId),
          () => team.changeBilling(userId, memberId, 'SELF'),
          () => team.resendInvite(userId, memberId),
        ];
        for (const attempt of attempts) {
          await expect(attempt()).rejects.toMatchObject({ status: 404 });
        }
        // These answer "nothing to remove" and change nothing.
        expect(await clinics.removeCover(userId)).toBeNull();
        expect(await clinics.removeLogo(userId)).toBeNull();
      }
      expect(
        await prisma.clinic.findUniqueOrThrow({ where: { id: clinicId } })
      ).toEqual(before);
      expect(
        await prisma.clinicMember.findUniqueOrThrow({ where: { id: memberId } })
      ).toMatchObject({ status: 'ACTIVE', billing: 'CLINIC' });
    });

    it('should write one history event per change, on her account and on the clinic', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const memberId = await join(owner.id, pro);
      await team.removeMember(owner.id, memberId);

      const types = async (where: object) =>
        (await prisma.accountEvent.findMany({ where })).map((e) => e.type);
      const hers = await types({ userId: pro.id });
      expect(hers).toEqual(
        expect.arrayContaining([
          'invite_received',
          'seat_accepted',
          'removed_from_clinic',
          'access_ending',
        ])
      );
      expect(hers).toHaveLength(4);
      // An address without an account leaves no personal history behind.
      const before = await prisma.accountEvent.count({
        where: { type: 'invite_received' },
      });
      await team.createInvite(owner.id, `${PREFIX}ninguem@example.com`, 'SELF');
      expect(
        await prisma.accountEvent.count({ where: { type: 'invite_received' } })
      ).toBe(before);
      const theirs = await types({ clinicId });
      expect(theirs).toEqual(
        expect.arrayContaining([
          'clinic_invite_sent',
          'clinic_member_joined',
          'clinic_member_removed',
        ])
      );
      const { hasClinicRelation } = await import('@/lib/account/historyView');
      expect(await hasClinicRelation(pro.id)).toBe(true);
      expect(await hasClinicRelation((await makeUser()).id)).toBe(false);
      // Running a clinic is not being in its team.
      expect(await hasClinicRelation(owner.id)).toBe(false);
      // Nothing about her own payments reaches the clinic.
      expect(theirs.filter((t) => t.startsWith('payment_'))).toEqual([]);

      await prisma.accountEvent.create({
        data: { userId: pro.id, type: 'payment_failed', dedupeKey: 'evt_1:x' },
      });
      await expect(
        prisma.accountEvent.create({
          data: {
            userId: pro.id,
            type: 'payment_failed',
            dedupeKey: 'evt_1:x',
          },
        })
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('should leave nothing changed when Stripe fails, and undo Stripe when the database fails', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: { paymentId: 'sub_fail' } });
      const { id } = await team.createInvite(owner.id, pro.email, 'CLINIC');
      mockStripeUpdate.mockRejectedValueOnce(new Error('stripe down'));
      await expect(
        team.acceptInvite({
          userId: pro.id,
          verifiedEmail: pro.email,
          memberId: id,
          confirmOwnCancel: true,
        })
      ).rejects.toMatchObject({ status: 502 });
      expect(
        (await prisma.clinicMember.findUniqueOrThrow({ where: { id } })).status
      ).toBe('INVITED');

      // Database failure after Stripe: the scheduled cancellation is undone.
      const { prisma: appDb } = await import('@/app/db');
      const tx = jest
        .spyOn(appDb, '$transaction')
        .mockRejectedValueOnce(new Error('db down'));
      mockStripeUpdate.mockClear();
      await expect(
        team.acceptInvite({
          userId: pro.id,
          verifiedEmail: pro.email,
          memberId: id,
          confirmOwnCancel: true,
        })
      ).rejects.toThrow('db down');
      tx.mockRestore();
      expect(mockStripeUpdate.mock.calls.map((c) => c[1])).toEqual([
        { cancel_at_period_end: true },
        { cancel_at_period_end: false },
      ]);
      expect(
        (await prisma.clinicMember.findUniqueOrThrow({ where: { id } })).status
      ).toBe('INVITED');
    });

    it('should keep 14 days of access and ask the question when removed or moved to "Só vincular"', async () => {
      const { owner } = await approvedClinic();
      const a = await makeUser({ sub: null });
      const b = await makeUser({ sub: null });
      const aId = await join(owner.id, a, 'CLINIC');
      const bId = await join(owner.id, b, 'CLINIC');

      await team.removeMember(owner.id, aId);
      await team.changeBilling(owner.id, bId, 'SELF');

      for (const [id, pro] of [
        [aId, a],
        [bId, b],
      ] as const) {
        const row = await prisma.clinicMember.findUniqueOrThrow({
          where: { id },
        });
        expect(row.accessUntil!.getTime()).toBeGreaterThan(
          Date.now() + 13 * DAY
        );
        expect(row.continuationAskedAt).not.toBeNull();
        expect(await hasAccess(pro.id)).toBe(true);
      }
      expect(
        (await prisma.clinicMember.findUniqueOrThrow({ where: { id: aId } }))
          .status
      ).toBe('ENDED');
      expect(mockEmail.sendClinicContinuationQuestion).toHaveBeenCalledTimes(2);

      // After the grace period, access ends.
      await prisma.clinicMember.updateMany({
        where: { id: { in: [aId, bId] } },
        data: { accessUntil: new Date(Date.now() - 1000) },
      });
      expect(await hasAccess(a.id)).toBe(false);
      expect(await hasAccess(b.id)).toBe(false);
    });

    it('should ask before moving an active member from "Só vincular" to "A clínica paga"', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const id = await join(owner.id, pro, 'SELF');
      await team.changeBilling(owner.id, id, 'CLINIC');
      expect(mockEmail.sendClinicBillingRequest).toHaveBeenCalledTimes(1);
      expect(await hasAccess(pro.id)).toBe(false); // nothing changes before she accepts
      expect((await team.getTeam(clinicId)).seatsUsed).toBe(1); // seat held

      const mine = await team.getMyClinics(pro.id, pro.email);
      expect(mine.invites[0]).toMatchObject({
        id,
        billingChange: true,
        billing: 'CLINIC',
      });
      await team.acceptInvite({
        userId: pro.id,
        verifiedEmail: pro.email,
        memberId: id,
        confirmOwnCancel: false,
      });
      expect(await hasAccess(pro.id)).toBe(true);
    });

    it('should offer to keep the own subscription after leaving, and undo the cancellation', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: { paymentId: 'sub_keep' } });
      await join(owner.id, pro, 'CLINIC', true);
      await team.leaveClinic(pro.id, clinicId);
      const mine = await team.getMyClinics(pro.id, pro.email);
      expect(mine.clinics[0]).toMatchObject({
        status: 'ENDED',
        canKeepOwn: true,
      });
      mockStripeUpdate.mockClear();
      await team.keepOwnSubscription(pro.id, clinicId);
      expect(mockStripeUpdate).toHaveBeenCalledWith('sub_keep', {
        cancel_at_period_end: false,
      });
      await expect(
        team.keepOwnSubscription(pro.id, clinicId)
      ).rejects.toMatchObject({
        status: 409,
      });
    });
  });

  describe('clinic stops paying (R4d)', () => {
    it('should ask the paid team once when the owner schedules her cancellation, and clear it if she undoes it', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const linked = await makeUser({ sub: null });
      const id = await join(owner.id, pro, 'CLINIC');
      await join(owner.id, linked, 'SELF');

      const periodEnd = new Date(Date.now() + 10 * DAY);
      expect(await life.onOwnerStoppedPaying(owner.id, periodEnd)).toBe(1);
      expect(await life.onOwnerStoppedPaying(owner.id, periodEnd)).toBe(0); // replayed webhook
      expect(mockEmail.sendClinicContinuationQuestion).toHaveBeenCalledTimes(1);
      const row = await prisma.clinicMember.findUniqueOrThrow({
        where: { id },
      });
      expect(row.accessUntil!.getTime()).toBe(periodEnd.getTime() + 14 * DAY);

      expect(await life.onOwnerResumedPaying(owner.id)).toBe(1);
      expect(mockEmail.sendClinicPaymentResumed).toHaveBeenCalledTimes(1);
      expect(
        (await prisma.clinicMember.findUniqueOrThrow({ where: { id } }))
          .accessUntil
      ).toBeNull();
    });

    it('should keep access for 14 days after the owner subscription ends, from the data alone', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      await join(owner.id, pro, 'CLINIC');
      // As customer.subscription.deleted leaves it (also tier FREE).
      await prisma.subscription.update({
        where: { userId: owner.id },
        data: { status: 'INACTIVE', tier: 'FREE' },
      });
      expect(await hasAccess(pro.id)).toBe(true);
      await prisma.$executeRaw`UPDATE "public"."Subscription" SET "updatedAt" = now() - interval '15 days' WHERE "userId" = ${owner.id}`;
      expect(await hasAccess(pro.id)).toBe(false);
    });

    it('should clear the question and tell the team when a suspension is lifted', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const id = await join(owner.id, pro);
      await clinics.moderateClinic(clinicId, { action: 'suspend' });
      await life.onClinicSuspended(clinicId);
      await clinics.moderateClinic(clinicId, { action: 'unsuspend' });
      mockEmail.sendClinicPaymentResumed.mockClear();

      expect(await life.onClinicUnsuspended(clinicId)).toBe(1);

      expect(
        await prisma.clinicMember.findUniqueOrThrow({ where: { id } })
      ).toMatchObject({ accessUntil: null, continuationAskedAt: null });
      expect(mockEmail.sendClinicPaymentResumed).toHaveBeenCalledTimes(1);
      expect(await hasAccess(pro.id)).toBe(true);
    });

    it('should keep access for 14 days after a suspension and ask the team', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      await join(owner.id, pro, 'CLINIC');
      await clinics.moderateClinic(clinicId, { action: 'suspend' });
      expect(await life.onClinicSuspended(clinicId)).toBe(1);
      expect(await hasAccess(pro.id)).toBe(true);
      await prisma.clinic.update({
        where: { id: clinicId },
        data: { suspendedAt: new Date(Date.now() - 15 * DAY) },
      });
      await prisma.clinicMember.updateMany({
        where: { clinicId },
        data: { accessUntil: new Date(Date.now() - 1000) },
      });
      expect(await hasAccess(pro.id)).toBe(false);
    });

    it('should record "conta gratuita", keep everything, and stop the reminders', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      await join(owner.id, pro, 'CLINIC');
      await makeProfile(pro.id, 'fono.gratuita');
      await life.onOwnerStoppedPaying(
        owner.id,
        new Date(Date.now() - 12 * DAY)
      );
      await team.chooseFreeAccount(pro.id, clinicId);
      await expect(
        team.chooseFreeAccount(pro.id, 'outra')
      ).rejects.toMatchObject({
        status: 409,
      });

      const job = await life.runClinicAccessJob(new Date());
      expect(job.reminders).toBe(0); // she already answered

      // After the date: free use, profile offline, nothing deleted.
      await life.runClinicAccessJob(new Date(Date.now() + 3 * DAY));
      await prisma.clinicMember.updateMany({
        where: { userId: pro.id },
        data: { accessUntil: new Date(Date.now() - 1000) },
      });
      await prisma.subscription.update({
        where: { userId: owner.id },
        data: {
          status: 'INACTIVE',
          currentPeriodEnd: new Date(Date.now() - 30 * DAY),
        },
      });
      await prisma.$executeRaw`UPDATE "public"."Subscription" SET "updatedAt" = now() - interval '30 days' WHERE "userId" = ${owner.id}`;
      expect(await hasAccess(pro.id)).toBe(false);
      expect(
        await profiles.getVisibleProfileBySlug('fono.gratuita')
      ).toBeNull();
      expect(
        await prisma.publicProfile.count({ where: { userId: pro.id } })
      ).toBe(1);
      expect(
        await prisma.publicHandle.count({ where: { handle: 'fono.gratuita' } })
      ).toBe(1);
    });

    it('should send one reminder 3 days before, one end notice, and delete expired invitations', async () => {
      const { owner } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      const id = await join(owner.id, pro, 'CLINIC');
      const { id: stale } = await team.createInvite(
        owner.id,
        'velho@example.com',
        'SELF'
      );
      await prisma.clinicMember.update({
        where: { id: stale },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const accessUntil = new Date(Date.now() + 2 * DAY);
      await life.askToContinue([id], accessUntil, 'owner_cancelled');
      mockEmail.sendClinicContinuationQuestion.mockClear();

      const first = await life.runClinicAccessJob(new Date());
      expect(first).toMatchObject({
        reminders: 1,
        endNotices: 0,
        expiredInvites: 1,
      });
      expect(
        mockEmail.sendClinicContinuationQuestion.mock.calls[0][0].kind
      ).toBe('reminder');
      expect((await life.runClinicAccessJob(new Date())).reminders).toBe(0);

      const later = new Date(accessUntil.getTime() + 1000);
      expect((await life.runClinicAccessJob(later)).endNotices).toBe(1);
      expect((await life.runClinicAccessJob(later)).endNotices).toBe(0);
      expect(mockEmail.sendClinicAccessEnded).toHaveBeenCalledTimes(1);
    });

    it('should switch to "Só vincular" when she subscribes on her own', async () => {
      const { owner, clinicId } = await approvedClinic();
      const pro = await makeUser({ sub: null });
      await join(owner.id, pro, 'CLINIC');
      const periodEnd = new Date(Date.now() + 5 * DAY);
      await life.onOwnerStoppedPaying(owner.id, periodEnd);
      expect(await team.pendingClinicAccessEnd(pro.id)).toEqual(
        new Date(periodEnd.getTime() + 14 * DAY)
      );
      await team.onOwnSubscriptionStarted(pro.id);
      const row = await prisma.clinicMember.findFirstOrThrow({
        where: { userId: pro.id },
      });
      expect(row).toMatchObject({
        billing: 'SELF',
        continuationChoice: 'OWN_SUBSCRIPTION',
      });
      expect((await team.getTeam(clinicId)).seatsUsed).toBe(0);
    });
  });

  describe('erasure (R10)', () => {
    it('should delete the clinic, its handle and memberships with the owner, and memberships with a professional', async () => {
      const { owner, clinicId } = await approvedClinic('clinica.apagar');
      const pro = await makeUser({ sub: null });
      await join(owner.id, pro, 'CLINIC');
      await prisma.subscription.deleteMany({ where: { userId: owner.id } });
      await prisma.consentAuditLog.deleteMany({
        where: { consentRecord: { userId: owner.id } },
      });
      await prisma.consentRecord.deleteMany({ where: { userId: owner.id } });
      await prisma.user.delete({ where: { id: owner.id } });
      expect(await prisma.clinic.count({ where: { id: clinicId } })).toBe(0);
      expect(await prisma.clinicMember.count({ where: { clinicId } })).toBe(0);
      expect(
        await prisma.publicHandle.count({ where: { handle: 'clinica.apagar' } })
      ).toBe(0);
    });
  });
});
