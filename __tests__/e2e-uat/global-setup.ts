import { clerkSetup } from '@clerk/testing/playwright';
import { PrismaClient } from '@prisma/client';
import {
  assertThrowawayDatabase,
  CLINIC_HANDLE,
  IS_LOCAL,
  TEST_EMAIL,
  TEST_HANDLE,
} from './env';

async function clerkApi<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.clerk.com/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Clerk ${path}: ${res.status}`);
  return res.json() as Promise<T>;
}

/** The signed-in test account in the Clerk development instance. */
async function testClerkUserId(): Promise<string> {
  const found = await clerkApi<{ id: string }[]>(
    `/users?email_address=${encodeURIComponent(TEST_EMAIL)}`
  );
  if (found[0]) return found[0].id;
  const created = await clerkApi<{ id: string }>('/users', {
    email_address: [TEST_EMAIL],
    // This Clerk instance requires a username.
    username: 'teste_e2e',
    first_name: 'Teste',
    last_name: 'Automatizado',
    skip_password_requirement: true,
  });
  return created.id;
}

const CITY = { uf: 'DF', cityIbgeCode: 5300108 };

/** A user with an active subscription and a public profile. */
async function seedSubscriber(
  prisma: PrismaClient,
  person: {
    clerkUserId: string;
    email: string;
    name: string;
    handle: string;
    published: boolean;
  }
): Promise<string> {
  const user = await prisma.user.upsert({
    where: { clerkUserId: person.clerkUserId },
    update: {},
    create: {
      clerkUserId: person.clerkUserId,
      email: person.email,
      fullName: person.name,
    },
  });
  const subscription = {
    tier: 'PRO',
    status: 'ACTIVE',
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
  } as const;
  await prisma.subscription.upsert({
    where: { userId: user.id },
    update: subscription,
    create: { userId: user.id, ...subscription },
  });
  const data = {
    ...CITY,
    slug: person.handle,
    displayName: person.name,
    crfa: '5-99999',
    specialties: ['LINGUAGEM' as const],
    ageGroups: ['CRIANCAS' as const],
    modalities: ['PRESENCIAL' as const],
    whatsapp: '61900000999',
    published: person.published,
  };
  const profile = await prisma.publicProfile.upsert({
    where: { userId: user.id },
    update: data,
    create: { userId: user.id, ...data },
  });
  await prisma.publicHandle.upsert({
    where: { handle: person.handle },
    update: {},
    create: { handle: person.handle, kind: 'PROFILE', profileId: profile.id },
  });
  return user.id;
}

/** A published clinic with two people on the team. */
async function seedClinic(prisma: PrismaClient): Promise<void> {
  const owner = await prisma.user.upsert({
    where: { clerkUserId: 'seed_e2e_owner' },
    update: {},
    create: {
      clerkUserId: 'seed_e2e_owner',
      email: 'e2e.dona@example.com',
      fullName: 'Dona de Teste',
    },
  });
  await prisma.subscription.upsert({
    where: { userId: owner.id },
    update: {},
    create: { userId: owner.id, tier: 'PRO', status: 'ACTIVE' },
  });
  const clinic = await prisma.clinic.upsert({
    where: { handle: CLINIC_HANDLE },
    update: {},
    create: {
      ...CITY,
      ownerId: owner.id,
      handle: CLINIC_HANDLE,
      name: 'Clínica de Teste',
      cnpj: '11222333000181',
      cep: '70000000',
      street: 'Rua de Teste',
      number: '1',
      neighborhood: 'Asa Sul',
      whatsapp: '61900000000',
      bio: 'Clínica criada pelos testes automatizados.',
      services: ['LINGUAGEM', 'FALA'],
      ageGroups: ['CRIANCAS'],
      status: 'APPROVED',
      published: true,
    },
  });
  await prisma.publicHandle.upsert({
    where: { handle: CLINIC_HANDLE },
    update: {},
    create: { handle: CLINIC_HANDLE, kind: 'CLINIC', clinicId: clinic.id },
  });
  for (const [key, name] of [
    ['ana', 'Ana Teste'],
    ['bia', 'Bia Teste'],
  ]) {
    const userId = await seedSubscriber(prisma, {
      clerkUserId: `seed_e2e_${key}`,
      email: `e2e.${key}@example.com`,
      name,
      handle: `teste.e2e.${key}`,
      published: true,
    });
    await prisma.clinicMember.upsert({
      where: { clinicId_userId: { clinicId: clinic.id, userId } },
      update: {},
      create: {
        clinicId: clinic.id,
        userId,
        status: 'ACTIVE',
        billing: 'SELF',
        acceptedAt: new Date(),
        expiresAt: new Date(),
      },
    });
  }
}

/**
 * Local mode only: seeds the throwaway database. Against UAT the tests are
 * read-only and nothing is prepared.
 */
export default async function globalSetup(): Promise<void> {
  if (!IS_LOCAL) return;
  assertThrowawayDatabase();
  await clerkSetup();
  const clerkUserId = await testClerkUserId();

  const prisma = new PrismaClient();
  try {
    await seedSubscriber(prisma, {
      clerkUserId,
      email: TEST_EMAIL,
      name: 'Teste Automatizado',
      handle: TEST_HANDLE,
      published: false,
    });
    await seedClinic(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
