import { clerkSetup } from '@clerk/testing/playwright';
import { PrismaClient } from '@prisma/client';
import { assertNotProduction, TEST_EMAIL, TEST_HANDLE } from './env';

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

/**
 * Makes sure the test account exists: a Clerk user, its database user with an
 * active subscription and an UNPUBLISHED public profile. Safe to repeat.
 */
export default async function globalSetup(): Promise<void> {
  assertNotProduction();
  await clerkSetup();

  const found = await clerkApi<{ id: string }[]>(
    `/users?email_address=${encodeURIComponent(TEST_EMAIL)}`
  );
  const clerkUserId =
    found[0]?.id ??
    (
      await clerkApi<{ id: string }>('/users', {
        email_address: [TEST_EMAIL],
        // This Clerk instance requires a username.
        username: 'teste_e2e',
        first_name: 'Teste',
        last_name: 'Automatizado',
        skip_password_requirement: true,
      })
    ).id;

  const prisma = new PrismaClient();
  try {
    // The Clerk webhook also creates this row, possibly at the same moment:
    // one retry then finds it.
    const upsertUser = () =>
      prisma.user.upsert({
        where: { clerkUserId },
        update: {},
        create: {
          clerkUserId,
          email: TEST_EMAIL,
          fullName: 'Teste Automatizado',
        },
      });
    const user = await upsertUser().catch(async () => {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      return upsertUser();
    });
    const subscription = {
      tier: 'PRO',
      status: 'ACTIVE',
      currentPeriodEnd: new Date(Date.now() + 365 * 86_400_000),
    } as const;
    await prisma.subscription.upsert({
      where: { userId: user.id },
      update: subscription,
      create: { userId: user.id, ...subscription },
    });
    const data = {
      slug: TEST_HANDLE,
      displayName: 'Teste Automatizado',
      crfa: '5-99999',
      uf: 'DF',
      cityIbgeCode: 5300108,
      specialties: ['LINGUAGEM' as const],
      ageGroups: ['CRIANCAS' as const],
      modalities: ['PRESENCIAL' as const],
      whatsapp: '61900000999',
      published: false,
      moderationBlocked: false,
    };
    const profile = await prisma.publicProfile.upsert({
      where: { userId: user.id },
      update: data,
      create: { userId: user.id, ...data },
    });
    await prisma.publicHandle.upsert({
      where: { handle: TEST_HANDLE },
      update: {},
      create: { handle: TEST_HANDLE, kind: 'PROFILE', profileId: profile.id },
    });
  } finally {
    await prisma.$disconnect();
  }
}
