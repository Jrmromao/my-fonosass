import { prisma } from '@/app/db';
import { apiError, apiOk } from '@/lib/api/response';
import { isKitsEnabled } from '@/lib/features';
import { kitSlugSchema } from '@/lib/kits/schema';
import { countKit } from '@/lib/kits/service';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { auth } from '@clerk/nextjs/server';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** An account counts for a kit only right after it was created. */
const NEW_ACCOUNT_MS = 30 * 60 * 1000;

/**
 * Called by the kit page when a visitor comes back from sign-up (R5, R8).
 * Approximate on purpose: nothing links the account to the kit; a cookie
 * keeps the same browser from counting twice.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  if (!isKitsEnabled()) return apiError('Não encontrado.', 404);
  const security = await SecurityMiddleware.apply(request, {
    requireAuth: true,
    requireCSRF: false,
    rateLimitType: 'general',
    validateInput: false,
  });
  if (!security.success) return security.response!;
  const { userId } = await auth();
  if (!userId) return apiError('Faça login para continuar.', 401);
  const slug = kitSlugSchema.safeParse((await params).slug);
  if (!slug.success) return apiError('Kit não encontrado.', 404);

  const cookie = `kit_conta_${slug.data}`;
  if (request.cookies.get(cookie)) return apiOk({ counted: false });
  const user = await prisma.user.findUnique({
    where: { clerkUserId: userId },
    select: { createdAt: true },
  });
  // The database row may not exist yet right after sign-up: that is new.
  if (user && Date.now() - user.createdAt.getTime() > NEW_ACCOUNT_MS) {
    return apiOk({ counted: false });
  }
  await countKit(slug.data, 'signups');
  const response = apiOk({ counted: true }, { noStore: true });
  response.headers.append(
    'Set-Cookie',
    `${cookie}=1; Path=/api/kits/${slug.data}; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`
  );
  return response;
}
