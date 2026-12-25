import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function createAdminUser() {
  // Explicit opt-in and no hardcoded identity (OWASP 2026-12-25, L10).
  if (process.env.ALLOW_DB_SCRIPT !== 'true') {
    throw new Error('Refusing to run: set ALLOW_DB_SCRIPT=true for the target database.');
  }
  const email = process.env.ADMIN_EMAIL;
  const clerkUserId = process.env.ADMIN_CLERK_USER_ID;
  if (!email || !clerkUserId) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_CLERK_USER_ID.');
  }
  try {
    console.log('🔧 Creating admin user...');

    // Create admin user
    const adminUser = await prisma.user.upsert({
      where: { email },
      update: {
        role: 'ADMIN',
      },
      create: {
        email,
        clerkUserId,
        fullName: 'Admin User',
        role: 'ADMIN',
      },
    });

    console.log('✅ Admin user created successfully!');
    console.log('📧 Email:', email);
    console.log('🔑 Clerk User ID:', adminUser.clerkUserId);
    console.log('👤 Role:', adminUser.role);
  } catch (error) {
    console.error('❌ Error creating admin user:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the function
if (require.main === module) {
  createAdminUser()
    .then(() => {
      console.log('🎉 Admin user setup completed!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Admin user setup failed:', error);
      process.exit(1);
    });
}

export default createAdminUser;
