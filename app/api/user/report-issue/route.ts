import { prisma } from '@/app/db';
import { COMPANY } from '@/lib/legal/company';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import {
  ISSUE_CATEGORY_LABELS,
  issueReportSchema,
} from '@/lib/support/issueReport';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/** In-app "Reportar problema": emails the report to support. */
export async function POST(request: NextRequest) {
  try {
    const securityResult = await SecurityMiddleware.apply(request, {
      requireAuth: true,
      requireCSRF: true,
      rateLimitType: 'general',
      validateInput: false,
    });
    if (!securityResult.success) return securityResult.response!;

    const { userId: clerkUserId } = await auth();
    const user = clerkUserId
      ? await prisma.user.findUnique({
          where: { clerkUserId },
          select: { email: true, fullName: true },
        })
      : null;
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401, headers: NO_STORE }
      );
    }

    const parsed = issueReportSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Descreva o problema com pelo menos 10 caracteres.',
        },
        { status: 400, headers: NO_STORE }
      );
    }

    // Lazy import: emailService builds a Resend client at module load.
    const { EmailService } = await import('@/services/emailService');
    await EmailService.sendIssueReport({
      supportEmail: COMPANY.contactEmail,
      userEmail: user.email,
      userName: user.fullName,
      categoryLabel: ISSUE_CATEGORY_LABELS[parsed.data.category],
      message: parsed.data.message,
      pagePath: parsed.data.pagePath,
    });

    return NextResponse.json(
      { success: true },
      { status: 201, headers: NO_STORE }
    );
  } catch (error) {
    logger.error('report-issue', 'Error sending issue report', error);
    return NextResponse.json(
      { success: false, error: 'Não foi possível enviar. Tente novamente.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
