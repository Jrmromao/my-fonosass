import { prisma } from '@/app/db';
import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import { getResourceViewer } from '@/lib/resources/access';
import { limitResourceRequest } from '@/lib/resources/rateLimit';
import { getClientIp } from '@/lib/security/clientIp';
import { hashIp } from '@/lib/security/hashIp';
import { NextRequest } from 'next/server';

export const POST = async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  try {
    const limited = await limitResourceRequest(request, 'download');
    if (limited) return limited;

    const { id } = await params;

    if (!id) {
      return apiError('Recurso não informado.', 400, { noStore: true });
    }

    const viewer = await getResourceViewer();
    const user = viewer.userId ? { id: viewer.userId } : null;

    // Pseudonymized: the raw IP is never stored for anonymous visitors.
    const ipAddress = hashIp(getClientIp(request));
    const userAgent =
      request.headers.get('user-agent')?.slice(0, 255) || 'unknown';

    // Check if resource exists and is published
    const resource = await prisma.resource.findUnique({
      where: {
        id,
        isPublished: true,
      },
      select: {
        id: true,
        title: true,
        downloadUrl: true,
        isFree: true,
      },
    });

    if (!resource) {
      return apiError('Recurso não encontrado.', 404, { noStore: true });
    }

    // Check if user has permission to download (if not free)
    if (!resource.isFree && !viewer.canAccessPremium) {
      return apiError(
        user
          ? 'É necessária uma assinatura ativa para este recurso.'
          : 'Entre na sua conta para acessar este recurso.',
        user ? 403 : 401,
        { noStore: true }
      );
    }

    // Record the download
    await prisma.resourceDownload.create({
      data: {
        resourceId: id,
        userId: user?.id,
        ipAddress,
        userAgent,
      },
    });

    // Update download count
    await prisma.resource.update({
      where: { id },
      data: {
        downloadCount: {
          increment: 1,
        },
      },
    });

    return apiOk(
      { downloadUrl: resource.downloadUrl, title: resource.title },
      { noStore: true }
    );
  } catch (error) {
    logger.error('resources', 'Failed to record download', error);
    return apiError('Não foi possível registrar o download.', 500, {
      noStore: true,
    });
  }
};
