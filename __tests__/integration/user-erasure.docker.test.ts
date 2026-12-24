/**
 * LGPD erasure against a real Postgres (yarn test:db).
 *
 * POST /api/user-data/delete erases a user with a hand-written list of
 * deleteMany calls, because most relations to "User" have no ON DELETE
 * CASCADE. Two things can silently break that right: a new user-owned table
 * missing from the list (the delete then fails on a foreign key), or rows
 * left behind. This file tests both with the real route and real constraints.
 */
jest.unmock('@prisma/client');

import { PrismaClient } from '@prisma/client';
import { NextRequest } from 'next/server';

const CLERK_ID = 'user_erasure_test_0001';

const mockDeleteClerkUser = jest.fn(async (_id: string) => undefined);
const mockUpdateMetadata = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: 'user_erasure_test_0001' }),
  clerkClient: async () => ({
    users: {
      updateUserMetadata: (...a: unknown[]) => mockUpdateMetadata(...a),
      deleteUser: (id: string) => mockDeleteClerkUser(id),
    },
  }),
}));

const mockStripeCancel = jest.fn(async (_id: string) => ({}));
const mockDeletePhoto = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('@/services/S3Service', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      deleteFile: (...a: unknown[]) => mockDeletePhoto(...a),
    }),
  },
}));

jest.mock('@/lib/stripe', () => ({
  stripe: { subscriptions: { cancel: (id: string) => mockStripeCancel(id) } },
}));

const mockClinicDeleted = jest.fn(async (_i: unknown) => undefined);
jest.mock('@/services/emailService', () => ({
  EmailService: { sendClinicDeleted: (i: unknown) => mockClinicDeleted(i) },
}));

// Rate limit / CSRF / auth gate are covered elsewhere; this file is about data.
jest.mock('@/lib/security/securityMiddleware', () => ({
  SecurityMiddleware: { apply: async () => ({ success: true }) },
}));

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

const post = async () => {
  const { POST } = await import('@/app/api/user-data/delete/route');
  return POST(
    new NextRequest('http://localhost/api/user-data/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmDeletion: true }),
    })
  );
};

/** A regular user with at least one row in every table that points at them. */
async function seedFullUser() {
  const author = await prisma.user.findFirstOrThrow({
    where: { role: 'ADMIN' },
  });
  const activity = await prisma.activity.findFirstOrThrow();
  const resource = await prisma.resource.create({
    data: {
      title: 'Recurso de teste',
      description: 'd',
      type: 'GUIDE',
      category: 'x',
      ageGroup: '3-5',
      tags: [],
      downloadUrl: '/d',
      viewUrl: '/v',
      createdById: author.id,
    },
  });

  createdResourceIds.push(resource.id);
  const user = await prisma.user.create({
    data: {
      clerkUserId: CLERK_ID,
      email: 'erasure-test@example.com',
      fullName: 'Pessoa Apagada',
      role: 'USER',
    },
  });
  const userId = user.id;

  await prisma.subscription.create({
    data: { userId, tier: 'PRO', status: 'ACTIVE', paymentId: 'sub_erasure' },
  });
  await prisma.downloadLimit.create({ data: { userId, downloads: 1 } });
  await prisma.download.create({ data: { userId, exerciseId: 'ex1' } });
  await prisma.downloadHistory.create({
    data: { userId, activityId: activity.id, fileName: 'a.pdf' },
  });
  const consent = await prisma.consentRecord.create({
    data: {
      userId,
      consentType: 'DATA_PROCESSING',
      purpose: 'teste',
      legalBasis: 'CONSENT',
      granted: true,
      ipAddress: '203.0.113.7',
    },
  });
  await prisma.consentAuditLog.create({
    data: { consentRecordId: consent.id, action: 'GRANTED' },
  });
  await prisma.dataRetentionLog.create({
    data: {
      userId,
      dataCategory: 'x',
      action: 'DELETE',
      recordsAffected: 1,
    },
  });
  await prisma.resourceDownload.create({
    data: { resourceId: resource.id, userId, ipAddress: '203.0.113.7' },
  });
  await prisma.resourceView.create({
    data: { resourceId: resource.id, userId },
  });
  await prisma.resourceRating.create({
    data: { resourceId: resource.id, userId, rating: 5 },
  });
  await prisma.dataExportRequest.create({
    data: { userId, expiresAt: new Date(Date.now() + 86_400_000) },
  });
  await prisma.dataCorrectionRequest.create({
    data: { userId, description: 'corrigir nome' },
  });
  await prisma.publicProfile.create({
    data: {
      userId,
      displayName: 'Pessoa Apagada',
      crfa: '3-11387',
      uf: 'SC',
      cityIbgeCode: 4205407,
      specialties: ['LINGUAGEM'],
      ageGroups: ['CRIANCAS'],
      modalities: ['PRESENCIAL'],
      whatsapp: '48991927516',
      slug: 'pessoa.apagada',
      photoKey: 'public-profiles/erasure/photo.webp',
      published: true,
    },
  });
  // Clinics (docs/specs/clinicas, R10): her own clinic with a team member,
  // and her membership in someone else's clinic.
  const other = await prisma.user.create({
    data: {
      clerkUserId: `${CLERK_ID}_other`,
      email: 'erasure-other@example.com',
      fullName: 'Outra Fono',
    },
  });
  const clinic = await prisma.clinic.create({
    data: {
      ownerId: userId,
      handle: 'clinica.apagada',
      name: 'Clínica Apagada',
      cnpj: '11222333000181',
      cep: '89700000',
      street: 'Rua',
      number: '1',
      neighborhood: 'Centro',
      uf: 'SC',
      cityIbgeCode: 4204301,
      whatsapp: '49999991234',
      logoKey: 'clinics/erasure/logo.webp',
      status: 'APPROVED',
    },
  });
  await prisma.publicHandle.create({
    data: { handle: 'clinica.apagada', kind: 'CLINIC', clinicId: clinic.id },
  });
  await prisma.clinicMember.create({
    data: {
      clinicId: clinic.id,
      userId: other.id,
      status: 'ACTIVE',
      expiresAt: new Date(),
    },
  });
  const otherClinic = await prisma.clinic.create({
    data: {
      ownerId: other.id,
      handle: 'clinica.outra',
      name: 'Clínica Outra',
      cnpj: '11222333000181',
      cep: '89700000',
      street: 'Rua',
      number: '2',
      neighborhood: 'Centro',
      uf: 'SC',
      cityIbgeCode: 4204301,
      whatsapp: '49999991234',
    },
  });
  await prisma.clinicMember.create({
    data: {
      clinicId: otherClinic.id,
      userId,
      status: 'ACTIVE',
      billing: 'SELF',
      expiresAt: new Date(),
    },
  });
  // Not theirs: an anonymous view must survive.
  await prisma.resourceView.create({
    data: { resourceId: resource.id, userId: null },
  });
  return { userId, resourceId: resource.id };
}

const createdResourceIds: string[] = [];

describe('LGPD erasure (real DB)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    // A failed earlier run must not leave a user that blocks the next one.
    await prisma.clinic.deleteMany({
      where: { owner: { clerkUserId: { startsWith: CLERK_ID } } },
    });
    await prisma.user.deleteMany({
      where: { clerkUserId: { startsWith: CLERK_ID } },
    });
  });

  afterAll(async () => {
    await prisma.clinic.deleteMany({
      where: { owner: { clerkUserId: { startsWith: CLERK_ID } } },
    });
    await prisma.user.deleteMany({
      where: { clerkUserId: { startsWith: CLERK_ID } },
    });
    // Other test files reset the seed with activity/user deleteMany: leave no
    // rows behind that would block them.
    await prisma.resource.deleteMany({
      where: { id: { in: createdResourceIds } },
    });
    await prisma.$disconnect();
  });

  it('should erase the user and every row that points at them, keep anonymous data', async () => {
    const { userId, resourceId } = await seedFullUser();
    const deletionsBefore = await prisma.accountDeletion.count();

    const res = await post();

    expect(res.status).toBe(200);
    expect(await prisma.user.count({ where: { id: userId } })).toBe(0);
    const left = await Promise.all([
      prisma.subscription.count({ where: { userId } }),
      prisma.downloadLimit.count({ where: { userId } }),
      prisma.download.count({ where: { userId } }),
      prisma.downloadHistory.count({ where: { userId } }),
      prisma.consentRecord.count({ where: { userId } }),
      prisma.consentAuditLog.count(),
      prisma.dataRetentionLog.count({ where: { userId } }),
      prisma.resourceDownload.count({ where: { userId } }),
      prisma.resourceView.count({ where: { userId } }),
      prisma.resourceRating.count({ where: { userId } }),
      prisma.dataExportRequest.count({ where: { userId } }),
      prisma.dataCorrectionRequest.count({ where: { userId } }),
      prisma.publicProfile.count({ where: { userId } }),
      prisma.clinic.count({ where: { ownerId: userId } }),
      prisma.clinicMember.count({ where: { userId } }),
      prisma.clinicMember.count({
        where: { clinic: { handle: 'clinica.apagada' } },
      }),
      prisma.publicHandle.count({ where: { handle: 'clinica.apagada' } }),
    ]);
    expect(left).toEqual(Array(left.length).fill(0));
    // The other professional and her own clinic stay.
    expect(
      await prisma.clinic.count({ where: { handle: 'clinica.outra' } })
    ).toBe(1);
    // Logo deleted and the team told (R10).
    expect(mockDeletePhoto).toHaveBeenCalledWith(
      expect.anything(),
      'clinics/erasure/logo.webp'
    );
    expect(mockClinicDeleted).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'erasure-other@example.com',
        clinicName: 'Clínica Apagada',
      })
    );

    // Anonymous proof of deletion: a row, with no id/email/name of the user.
    expect(await prisma.accountDeletion.count()).toBe(deletionsBefore + 1);
    // Rows that never belonged to the user are untouched.
    expect(
      await prisma.resourceView.count({ where: { resourceId, userId: null } })
    ).toBe(1);

    expect(mockStripeCancel).toHaveBeenCalledWith('sub_erasure');
    // The profile photo object in S3 is deleted too.
    expect(mockDeletePhoto).toHaveBeenCalledWith(
      expect.anything(),
      'public-profiles/erasure/photo.webp'
    );
    expect(mockDeleteClerkUser).toHaveBeenCalledWith(CLERK_ID);
  });

  it('should refuse (409) and delete nothing for an account that authored content', async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { role: 'ADMIN' },
    });
    await prisma.user.update({
      where: { id: admin.id },
      data: { clerkUserId: CLERK_ID },
    });

    const res = await post();

    expect(res.status).toBe(409);
    expect(await prisma.user.count({ where: { id: admin.id } })).toBe(1);
    expect(mockDeleteClerkUser).not.toHaveBeenCalled();
    await prisma.user.update({
      where: { id: admin.id },
      data: { clerkUserId: 'test-user-clerk' },
    });
  });

  it('should list every foreign key to "User" that blocks deletion, and the route must handle each', async () => {
    // confdeltype: a = NO ACTION, r = RESTRICT (both block user.delete).
    const rows = await prisma.$queryRaw<{ tbl: string; col: string }[]>`
      SELECT c.conrelid::regclass::text AS tbl, a.attname AS col
      FROM pg_constraint c
      JOIN pg_attribute a
        ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.contype = 'f'
        AND c.confrelid = '"User"'::regclass
        AND c.confdeltype IN ('a', 'r')
      ORDER BY 1, 2`;
    // regclass quotes mixed-case names ("Activity"): compare without quotes.
    const blocking = rows.map((r) => `${r.tbl.replace(/"/g, '')}.${r.col}`);

    // Tables the delete route erases explicitly before deleting the user.
    const erasedByRoute = [
      'consent_records.userId',
      'download_history.userId',
      'downloads.userId',
      'Subscription.userId',
    ];
    // Authored content: the route refuses these accounts (409), by design.
    const refusedByRoute = ['Activity.createdById'];

    // If this fails, a relation to User was added without ON DELETE CASCADE
    // and without being added to app/api/user-data/delete/route.ts. Either
    // add the deleteMany there (and to erasedByRoute) or give the relation
    // onDelete: Cascade / SetNull in a new migration.
    const unhandled = blocking.filter(
      (b) => ![...erasedByRoute, ...refusedByRoute].includes(b)
    );
    expect(unhandled).toEqual([]);
    for (const known of erasedByRoute) expect(blocking).toContain(known);
  });
});
