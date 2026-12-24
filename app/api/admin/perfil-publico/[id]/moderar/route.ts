import { AuthzError, requireAdmin } from '@/lib/activities/approval';
import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { isPublicProfileEnabled } from '@/lib/features';
import { logger } from '@/lib/logger';
import { revalidateProfilePages } from '@/lib/public-profile/ownerView';
import { moderateSchema } from '@/lib/public-profile/schema';
import {
  PublicProfileError,
  setModeration,
} from '@/lib/public-profile/service';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import type { NextRequest } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const idSchema = z.string().min(1).max(64);

/**
 * Admin moderation of a public profile (R9). Blocking takes the profile down
 * and stops the owner from publishing it again until it is unblocked.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isPublicProfileEnabled()) {
    return apiError('Não encontrado.', 404, { noStore: true });
  }

  const security = await SecurityMiddleware.apply(request, {
    requireAuth: true,
    requireCSRF: true,
    rateLimitType: 'general',
  });
  if (!security.success) return security.response!;

  let adminId: string;
  try {
    adminId = (await requireAdmin()).dbUserId;
  } catch (error) {
    if (error instanceof AuthzError) {
      return apiError(
        error.status === 401 ? 'Faça login para continuar.' : 'Acesso negado.',
        error.status,
        { noStore: true }
      );
    }
    throw error;
  }

  const id = idSchema.safeParse((await params).id);
  if (!id.success)
    return apiError('Perfil não encontrado.', 404, { noStore: true });

  const body = moderateSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError('Informe se o perfil deve ser bloqueado.', 400, {
      noStore: true,
      fields: body.error.flatten().fieldErrors,
    });
  }

  try {
    const profile = await setModeration(id.data, body.data.blocked);
    revalidateProfilePages(profile);
    await recordAudit({
      action: AuditAction.PUBLIC_PROFILE_MODERATE,
      actorType: 'ADMIN',
      actorId: adminId,
      targetType: 'PublicProfile',
      targetId: profile.id,
      metadata: { blocked: body.data.blocked },
      request,
    });
    return apiOk(
      {
        id: profile.id,
        moderationBlocked: profile.moderationBlocked,
        published: profile.published,
      },
      { noStore: true }
    );
  } catch (error) {
    if (error instanceof PublicProfileError) {
      return apiError(error.message, error.status, { noStore: true });
    }
    logger.error('public-profile', 'Failed to moderate profile', error, {
      profileId: id.data,
    });
    return apiError('Não foi possível moderar o perfil.', 500, {
      noStore: true,
    });
  }
}
