import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/app/db';
import { logger } from '@/lib/logger';

// Helper function to validate user ID format
export function isValidUserId(userId: string): boolean {
  return /^user_[a-zA-Z0-9]{10,}$/.test(userId);
}

// Helper function to validate email format
export function isValidEmail(email: string): boolean {
  const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return EMAIL_REGEX.test(email);
}

// Helper function to sanitize string inputs
export function sanitizeString(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .trim()
    .substring(0, 255);
}

// Helper function to create or update a user
export async function createOrUpdateUser(
  clerkUserId: string,
  email: string,
  firstName: string | null,
  lastName: string | null
): Promise<boolean> {
  if (!isValidUserId(clerkUserId)) {
    logger.warn('userservice', 'Invalid Clerk user ID format');
    return false;
  }

  if (!isValidEmail(email)) {
    logger.warn('userservice', 'Invalid email format');
    return false;
  }

  const sanitizedFirstName = sanitizeString(firstName);
  const sanitizedLastName = sanitizeString(lastName);

  const fullName =
    `${sanitizedFirstName} ${sanitizedLastName}`.trim() || 'User';

  try {
    await prisma.user.create({
      data: {
        clerkUserId,
        email,
        fullName,
      },
    });

    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      logger.error('userservice', 'Database error processing user', error, {
        code: error.code,
      });
    } else {
      logger.error(
        'userservice',
        'Error in user operation',
        typeof error === 'object' ? (error as Error).message : 'Unknown error'
      );
    }
    return false;
  }
}
