import 'server-only';
import { apiError } from '@/lib/api/response';
import { getOrCreateDbUser, type DbUser } from '@/lib/auth/dbUser';
import { getEffectiveAccess } from '@/lib/auth/viewAs';
import { isClinicRegistrationOpen, isClinicsEnabled } from '@/lib/features';
import { logger } from '@/lib/logger';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { auth, clerkClient } from '@clerk/nextjs/server';
import type { NextRequest, NextResponse } from 'next/server';
import { ClinicError } from './errors';
import { isClinicAdministrator } from './permissions';

type Guarded =
  { user: DbUser; clerkUserId: string } | { response: NextResponse | Response };

/**
 * Gate for every /api/painel clinic route: flag, CSRF on writes, rate limit,
 * login, database user and, for the clinic owner's routes, an active
 * subscription (R1). Professionals answering invitations need only a login.
 */
export async function guardClinicRoute(
  request: NextRequest,
  {
    mutation,
    subscriber,
    rateLimitType = 'general',
  }: {
    mutation: boolean;
    subscriber: boolean;
    rateLimitType?: 'general' | 'fileUpload';
  }
): Promise<Guarded> {
  if (!isClinicsEnabled()) {
    return { response: apiError('Não encontrado.', 404, { noStore: true }) };
  }
  const security = await SecurityMiddleware.apply(request, {
    requireAuth: true,
    requireCSRF: mutation,
    // Writes only: panel reads (live @ check, team, invitations) would use up
    // the shared per-IP budget and block the save itself ("Too many requests").
    rateLimitType: mutation ? rateLimitType : undefined,
  });
  if (!security.success) return { response: security.response! };

  const { userId } = await auth();
  if (!userId) {
    return {
      response: apiError('Faça login para continuar.', 401, { noStore: true }),
    };
  }
  const user = await getOrCreateDbUser(userId);
  if (!user) {
    return {
      response: apiError('Usuário não encontrado.', 404, { noStore: true }),
    };
  }
  // An administrator of a clinic needs neither a subscription nor open
  // registration; what she may do is checked by each service (R3).
  if (subscriber && !(await isClinicAdministrator(user.id))) {
    const access = await getEffectiveAccess(user);
    if (!access.isAdmin && !isClinicRegistrationOpen()) {
      return {
        response: apiError(
          'O cadastro de clínicas ainda não está aberto.',
          403,
          { noStore: true }
        ),
      };
    }
    if (!access.subscribed && !access.isAdmin) {
      return {
        response: apiError(
          'O cadastro de clínica é exclusivo para assinantes.',
          403,
          { noStore: true }
        ),
      };
    }
  }
  return { user, clerkUserId: userId };
}

/**
 * Current primary e-mail of the Clerk user, only if verified (D4). Read
 * live, so a changed or unverified address never links an invitation.
 */
export async function getVerifiedPrimaryEmail(
  clerkUserId: string
): Promise<string | null> {
  try {
    const clerkUser = await (await clerkClient()).users.getUser(clerkUserId);
    const primary = clerkUser.emailAddresses.find(
      (e) => e.id === clerkUser.primaryEmailAddressId
    );
    if (!primary || primary.verification?.status !== 'verified') return null;
    return primary.emailAddress.toLowerCase();
  } catch (error) {
    logger.error('clinics', 'Failed to read Clerk e-mail', error);
    return null;
  }
}

/** Maps expected errors to the response; logs and hides the rest. */
export function clinicErrorResponse(
  error: unknown,
  fallback: string,
  context: Record<string, string>
): Response {
  if (error instanceof ClinicError) {
    // error.data is not sent: the panel already has it from GET (e.g. the
    // own subscription end date shown before accepting).
    return apiError(error.message, error.status, { noStore: true });
  }
  logger.error('clinics', fallback, error, context);
  return apiError(fallback, 500, { noStore: true });
}

/** Admin routes for clinics (R2, R4a, R11): flag, CSRF on writes, real admin role. */
export async function guardClinicAdmin(
  request: NextRequest,
  { mutation }: { mutation: boolean }
): Promise<{ adminId: string } | { response: NextResponse | Response }> {
  if (!isClinicsEnabled()) {
    return { response: apiError('Não encontrado.', 404, { noStore: true }) };
  }
  const security = await SecurityMiddleware.apply(request, {
    requireAuth: true,
    requireCSRF: mutation,
    rateLimitType: 'general',
  });
  if (!security.success) return { response: security.response! };
  const { AuthzError, requireAdmin } =
    await import('@/lib/activities/approval');
  try {
    return { adminId: (await requireAdmin()).dbUserId };
  } catch (error) {
    if (error instanceof AuthzError) {
      return {
        response: apiError(
          error.status === 401
            ? 'Faça login para continuar.'
            : 'Acesso negado.',
          error.status,
          { noStore: true }
        ),
      };
    }
    throw error;
  }
}
