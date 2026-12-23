import { prisma } from '@/app/db';
import { apiError } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import { generateResourcePDF } from '@/lib/pdfGenerator';
import { getResourceViewer } from '@/lib/resources/access';
import { limitResourceRequest } from '@/lib/resources/rateLimit';
import { getClientIp } from '@/lib/security/clientIp';
import { hashIp } from '@/lib/security/hashIp';
import { NextRequest, NextResponse } from 'next/server';

export const GET = async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  try {
    // Anonymous callers allowed, and each call renders a PDF: rate limit first.
    const limited = await limitResourceRequest(request, 'download');
    if (limited) return limited;

    const { id } = await params;

    if (!id) {
      return apiError('Recurso não informado.', 400, { noStore: true });
    }

    // Who is asking (anonymous allowed for free resources)
    const viewer = await getResourceViewer();
    const user = viewer.userId ? { id: viewer.userId } : null;

    // Pseudonymized: the raw IP is never stored for anonymous visitors.
    const ipAddress = hashIp(getClientIp(request));
    const userAgent =
      request.headers.get('user-agent')?.slice(0, 255) || 'unknown';

    // Check if resource exists and is published (support both ID and slug)
    const resource = await prisma.resource.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
        isPublished: true,
      },
      select: {
        id: true,
        title: true,
        description: true,
        content: true,
        category: true,
        ageGroup: true,
        tags: true,
        downloadCount: true,
        rating: true,
        createdAt: true,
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
        resourceId: resource.id,
        userId: user?.id,
        ipAddress,
        userAgent,
      },
    });

    // Update download count
    await prisma.resource.update({
      where: { id: resource.id },
      data: {
        downloadCount: {
          increment: 1,
        },
      },
    });

    try {
      // Generate PDF from resource content
      const pdfBuffer = await generateResourcePDF({
        title: resource.title,
        description: resource.description,
        content: resource.content || '',
        category: resource.category,
        ageGroup: resource.ageGroup,
        tags: resource.tags,
        downloadCount: resource.downloadCount,
        rating: resource.rating,
        createdAt: resource.createdAt.toISOString(),
      });

      // Return the generated PDF
      return new NextResponse(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${resource.title.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '-')}.pdf"`,
          'Content-Length': pdfBuffer.length.toString(),
          'Cache-Control': 'no-cache',
        },
      });
    } catch (pdfError) {
      // Generic message only; details stay in the server log.
      logger.error('resources', 'Failed to generate PDF', pdfError);
      return apiError('Não foi possível gerar o PDF.', 500, { noStore: true });
    }
  } catch (error) {
    logger.error('resources', 'Failed to serve PDF file', error);
    return apiError('Não foi possível baixar o arquivo.', 500, {
      noStore: true,
    });
  }
};
