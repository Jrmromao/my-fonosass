import { getDbUserId } from '@/lib/auth/dbUser';
import { apiError } from '@/lib/api/response';
import { recordConsentSchema } from '@/lib/consent/requestSchemas';
import { logger } from '@/lib/logger';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { ConsentService } from '@/lib/services/consentService';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    // Apply security middleware with CSRF protection
    const securityResult = await SecurityMiddleware.apply(request, {
      requireAuth: true,
      requireCSRF: true,
      rateLimitType: 'general',
    });

    if (!securityResult.success) {
      return securityResult.response!;
    }

    const { userId } = await auth();

    const parsed = recordConsentSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return apiError('Preferências de consentimento inválidas.', 400, {
        noStore: true,
        fields: parsed.error.flatten().fieldErrors,
      });
    }
    const { preferences } = parsed.data;

    // Get client IP and user agent
    const ipAddress =
      request.headers.get('x-forwarded-for') ||
      request.headers.get('x-real-ip') ||
      'unknown';
    const userAgent = request.headers.get('user-agent') || 'unknown';

    const dbUserId = userId ? await getDbUserId(userId) : null;
    if (!dbUserId) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Record consent
    const consentRecords = await ConsentService.recordConsent({
      userId: dbUserId,
      preferences,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      message: 'Consent preferences saved successfully',
      consentRecords,
    });
  } catch (error) {
    logger.error('consent', 'Error saving consent', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const dbUserId = await getDbUserId(userId);
    if (!dbUserId) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const consentRecords = await ConsentService.getUserConsentStatus(dbUserId);

    return NextResponse.json({
      success: true,
      consentRecords,
    });
  } catch (error) {
    logger.error('consent', 'Error fetching consent status', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
