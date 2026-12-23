import { getDbUserId } from '@/lib/auth/dbUser';
import { apiError } from '@/lib/api/response';
import { withdrawConsentSchema } from '@/lib/consent/requestSchemas';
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
    const dbUserId = userId ? await getDbUserId(userId) : null;
    if (!dbUserId) {
      return NextResponse.json(
        { success: false, message: 'User not found' },
        { status: 404 }
      );
    }

    const parsed = withdrawConsentSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return apiError('Tipo de consentimento inválido.', 400, {
        noStore: true,
        fields: parsed.error.flatten().fieldErrors,
      });
    }
    const { consentType, reason } = parsed.data;

    await ConsentService.withdrawConsent(
      dbUserId,
      consentType,
      reason || 'Usuário retirou consentimento via painel'
    );

    return NextResponse.json({
      success: true,
      message: 'Consent withdrawn successfully',
    });
  } catch (error) {
    logger.error('consent-withdraw', 'Error withdrawing consent', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
