import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;

// Per test file (jest.setup.db.js): connect to the database that
// db-global-setup.ts started and migrated, and reset the seed data. The
// schema itself only ever comes from the migrations (test-database.ts).
export async function setupDockerTest() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL unset: run these tests with `yarn test:db`');
  }
  prisma = new PrismaClient({ datasources: { db: { url } } });
  await prisma.$connect();

  console.log('Seeding test data...');
  await seedTestData();

  return prisma;
}

async function seedTestData() {
  try {
    if (!prisma) throw new Error('Prisma client not initialized');

    // Clean existing data
    await prisma.downloadLimit.deleteMany({});
    await prisma.activity.deleteMany({});
    await prisma.user.deleteMany({});

    const user = await prisma.user.create({
      data: {
        clerkUserId: 'test-user-clerk',
        email: 'test@almanaquedafala.com.br',
        fullName: 'Test User',
        role: 'ADMIN',
      },
    });

    // Seed activities
    const phonemes = ['P', 'R', 'S'];
    for (const phoneme of phonemes) {
      for (let i = 0; i < 5; i++) {
        await prisma.activity.create({
          data: {
            name: `Test Activity ${phoneme}-${i}`,
            description: `Test description for phoneme /${phoneme}/`,
            type: 'SPEECH',
            phoneme,
            isPublic: true,
            status: 'PUBLISHED',
            createdById: user.id,
          },
        });
      }
    }

    // Pending activity
    await prisma.activity.create({
      data: {
        name: 'Pending Activity',
        description: '{"titulo":"Test","objetivo":"Test"}',
        type: 'SPEECH',
        phoneme: 'R',
        isPublic: false,
        status: 'PENDING_REVIEW',
        createdById: user.id,
      },
    });

    // Download limit
    await prisma.downloadLimit.create({
      data: { userId: user.id, downloads: 2, resetDate: new Date() },
    });

    console.log('Test data seeded: 15 activities + 1 pending');
  } catch (error: any) {
    console.error('SEED ERROR:', error.message);
    throw error;
  }
}

export async function teardownDockerTest() {
  if (prisma) {
    await prisma.activity.deleteMany({});
    await prisma.downloadLimit.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.$disconnect();
  }
  // The container is stopped once, in db-global-teardown.ts.
}

export function getTestPrisma() {
  return prisma;
}
