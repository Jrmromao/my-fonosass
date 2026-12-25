import { getDbUserId } from '@/lib/auth/dbUser';
import { recordConsentSchema } from '@/lib/consent/requestSchemas';
import { getClientIp } from '@/lib/security/clientIp';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { ConsentService } from '@/lib/services/consentService';
import { auth } from '@clerk/nextjs/server';
import { ConsentMethod } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

export async function POST(request: NextRequest) {
  try {
    const security = await SecurityMiddleware.apply(request, {
      requireAuth: true,
      requireCSRF: true,
      rateLimitType: 'general',
    });
    if (!security.success) return security.response!;

    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized' },
        { status: 401 }
      );
    }

    const parsed = recordConsentSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: 'Preferências de consentimento inválidas.' },
        { status: 400 }
      );
    }
    const { preferences } = parsed.data;

    const dbUserId = await getDbUserId(userId);
    if (!dbUserId) {
      return NextResponse.json(
        { success: false, message: 'User not found' },
        { status: 404 }
      );
    }

    await ConsentService.recordConsent({
      userId: dbUserId,
      preferences,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent') ?? undefined,
      consentMethod: ConsentMethod.GRANULAR,
    });

    return NextResponse.json({
      success: true,
      message: 'Consent recorded successfully',
    });
  } catch (error) {
    logger.error('record', 'Error recording consent', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
