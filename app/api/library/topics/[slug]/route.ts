import { apiError, apiOk } from '@/lib/api/response';
import { getTopicAbout, getTopicPublicBody } from '@/lib/libraryTopicContent';
import { logger } from '@/lib/logger';
import { auth } from '@clerk/nextjs/server';
import { z } from 'zod';

// Paragraph of a library topic page (admin text or the default), and whether
// the topic has a longer public text (/atividades/[slug]#sobre) to link to.

const paramsSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,40}$/) });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { userId } = await auth();
  if (!userId) {
    return apiError('Unauthorized', 401, { noStore: true });
  }
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    return apiError('Tema inválido', 400, { noStore: true });
  }

  try {
    const { slug } = parsed.data;
    const [about, publicBody] = await Promise.all([
      getTopicAbout(slug),
      // Optional: a failure only hides the link.
      getTopicPublicBody(slug).catch((error) => {
        logger.warn('library-topic', 'Could not check public text', {
          slug,
          reason: error instanceof Error ? error.message : 'unknown',
        });
        return null;
      }),
    ]);
    if (about === null) {
      return apiError('Tema não encontrado', 404, { noStore: true });
    }
    // No HTTP cache: an admin's edit must show on the next visit.
    return apiOk(
      { about, hasPublicText: publicBody !== null },
      { noStore: true }
    );
  } catch (error) {
    logger.error('library-topic', 'Failed to load topic text', error, {
      slug: parsed.data.slug,
    });
    return apiError('Falha ao carregar o texto', 500, { noStore: true });
  }
}
