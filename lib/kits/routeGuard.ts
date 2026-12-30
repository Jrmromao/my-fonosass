import 'server-only';
import { errorResponse, requireAdmin } from '@/lib/activities/approval';
import { apiError } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import type { NextRequest } from 'next/server';
import { type KitInput, kitInputSchema } from './schema';
import { KitError } from './service';

export async function guardKitAdmin(
  request: NextRequest,
  { mutation }: { mutation: boolean }
): Promise<{ adminId: string } | { response: Response }> {
  if (mutation) {
    const security = await SecurityMiddleware.apply(request, {
      requireAuth: true,
      requireCSRF: true,
      rateLimitType: 'general',
      validateInput: false,
    });
    if (!security.success) return { response: security.response! };
  }
  try {
    return { adminId: (await requireAdmin()).dbUserId };
  } catch (error) {
    const { body, status } = errorResponse(error);
    return { response: apiError(body.error, status, { noStore: true }) };
  }
}

export async function readKit(
  request: NextRequest
): Promise<{ data: KitInput } | { response: Response }> {
  const parsed = kitInputSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (parsed.success) return { data: parsed.data };
  return {
    response: apiError('Confira os campos do kit.', 400, {
      fields: parsed.error.flatten().fieldErrors,
      noStore: true,
    }),
  };
}

export function kitFailure(error: unknown): Response {
  if (error instanceof KitError) {
    return apiError(error.message, error.status, { noStore: true });
  }
  logger.error('kits', 'Kit request failed', error);
  return apiError('Não foi possível concluir. Tente novamente.', 500, {
    noStore: true,
  });
}
