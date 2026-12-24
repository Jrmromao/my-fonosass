import 'server-only';
import { apiError } from '@/lib/api/response';
import { getOrCreateDbUser, type DbUser } from '@/lib/auth/dbUser';
import { getEffectiveAccess } from '@/lib/auth/viewAs';
import { isPublicProfileEnabled } from '@/lib/features';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { auth } from '@clerk/nextjs/server';
import type { NextRequest, NextResponse } from 'next/server';

type Guarded = { user: DbUser } | { response: NextResponse | Response };

/**
 * Shared gate of the /api/painel/perfil-publico routes:
 * flag off -> 404; not signed in -> 401; CSRF/rate limit (mutations);
 * not a subscriber (or admin) -> 403.
 */
export async function guardProfileOwner(
  request: NextRequest,
  {
    mutation,
    rateLimitType,
  }: { mutation: boolean; rateLimitType?: 'general' | 'fileUpload' }
): Promise<Guarded> {
  if (!isPublicProfileEnabled()) {
    return { response: apiError('Não encontrado.', 404, { noStore: true }) };
  }

  const security = await SecurityMiddleware.apply(request, {
    requireAuth: true,
    requireCSRF: mutation,
    // Writes always count; reads only when the route asks (PDFs). The live @
    // check and the panel loads used up the shared per-IP budget and then
    // blocked the save itself ("Too many requests").
    rateLimitType: rateLimitType ?? (mutation ? 'general' : undefined),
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

  const access = await getEffectiveAccess(user);
  if (!access.subscribed && !access.isAdmin) {
    return {
      response: apiError('O perfil público é exclusivo para assinantes.', 403, {
        noStore: true,
      }),
    };
  }
  return { user };
}
