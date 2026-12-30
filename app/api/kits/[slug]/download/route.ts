import { apiError } from '@/lib/api/response';
import { getOrCreateDbUser } from '@/lib/auth/dbUser';
import { getEffectiveAccess } from '@/lib/auth/viewAs';
import { isKitsEnabled } from '@/lib/features';
import { contentDisposition } from '@/lib/files/filename';
import { zipStream } from '@/lib/files/zipStream';
import { prepareKitDownload } from '@/lib/kits/download';
import { kitSlugSchema } from '@/lib/kits/schema';
import { countKit } from '@/lib/kits/service';
import { logger } from '@/lib/logger';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { auth } from '@clerk/nextjs/server';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/** The kit as one zip. Counts one kit download (not the team's own). */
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

  try {
    const user = await getOrCreateDbUser(userId);
    if (!user) return apiError('Conta não encontrada.', 404);
    const access = await getEffectiveAccess(user);
    const kit = await prepareKitDownload(slug.data, user, access);
    if (!kit.ok) {
      return kit.reason === 'not_found'
        ? apiError('Kit não encontrado.', 404)
        : apiError('Assine o plano Profissional para baixar este kit.', 403);
    }
    if (!access.isAdmin) await countKit(slug.data, 'downloads');
    return new Response(zipStream(kit.entries), {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': 'application/zip',
        'Content-Disposition': contentDisposition(kit.zipName),
      },
    });
  } catch (error) {
    logger.error('kits', 'Kit download failed', error);
    return apiError('Não foi possível gerar o download.', 500);
  }
}
