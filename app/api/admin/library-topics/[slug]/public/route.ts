export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import { errorResponse, requireAdmin } from '@/lib/activities/approval';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { TOPIC_PUBLIC_MAX } from '@/lib/libraryTopicContent';
import { TEMPLATE_PLACEHOLDER } from '@/lib/topicPublicTemplate';
import { isEditableTopic } from '@/lib/libraryTopics';
import { PUBLIC_ACTIVITIES_PATH, listPublicTopics } from '@/lib/publicTopics';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

// Admin: save (PUT) or remove (DELETE) the public page text of a topic
// (/atividades/[slug]). Markdown; rendered sanitized on the page.

const NO_STORE = { 'Cache-Control': 'private, no-store' };

const paramsSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,40}$/) });
const putSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Escreva o texto da página.')
    .max(TOPIC_PUBLIC_MAX, `Use no máximo ${TOPIC_PUBLIC_MAX} caracteres.`)
    // The admin template marks what to write with "[Escreva aqui: ...]".
    .refine((text) => !TEMPLATE_PLACEHOLDER.test(text), {
      message:
        'Ainda há trechos “[Escreva aqui…]” do modelo. Complete ou apague antes de salvar.',
    }),
});

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

/** CSRF + rate limit, then admin; returns the slug when all pass. */
async function guard(
  request: NextRequest,
  params: Promise<{ slug: string }>
): Promise<{ response: NextResponse } | { slug: string; adminId: string }> {
  const security = await SecurityMiddleware.apply(request, {
    requireAuth: true,
    requireCSRF: true,
    rateLimitType: 'general',
    validateInput: false,
  });
  if (!security.success) return { response: security.response! };
  const { dbUserId } = await requireAdmin();

  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success || !isEditableTopic(parsed.data.slug)) {
    return { response: fail('Tema não encontrado', 404) };
  }
  return { slug: parsed.data.slug, adminId: dbUserId };
}

/** Show the change now instead of after the page's hourly refresh. */
function refreshPublicPage(librarySlug: string) {
  const topic = listPublicTopics().find((t) => t.slug === librarySlug);
  if (topic) revalidatePath(`${PUBLIC_ACTIVITIES_PATH}/${topic.publicSlug}`);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const g = await guard(request, params);
    if ('response' in g) return g.response;

    const body = putSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return fail(body.error.issues[0]?.message ?? 'Texto inválido', 400);
    }

    const row = await prisma.libraryTopicPublicContent.upsert({
      where: { slug: g.slug },
      create: { slug: g.slug, body: body.data.body, updatedById: g.adminId },
      update: { body: body.data.body, updatedById: g.adminId },
      select: { slug: true, body: true, updatedAt: true },
    });

    await recordAudit({
      action: AuditAction.LIBRARY_TOPIC_PUBLIC_UPDATE,
      actorType: 'ADMIN',
      actorId: g.adminId,
      targetType: 'LibraryTopicPublicContent',
      targetId: g.slug,
      metadata: { length: row.body.length },
      request,
    });

    refreshPublicPage(g.slug);

    return NextResponse.json(
      {
        success: true,
        data: { ...row, updatedAt: row.updatedAt.toISOString() },
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    const { body, status } = errorResponse(error);
    return NextResponse.json(body, { status, headers: NO_STORE });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const g = await guard(request, params);
    if ('response' in g) return g.response;

    await prisma.libraryTopicPublicContent.deleteMany({
      where: { slug: g.slug },
    });

    await recordAudit({
      action: AuditAction.LIBRARY_TOPIC_PUBLIC_RESET,
      actorType: 'ADMIN',
      actorId: g.adminId,
      targetType: 'LibraryTopicPublicContent',
      targetId: g.slug,
      request,
    });

    refreshPublicPage(g.slug);

    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    const { body, status } = errorResponse(error);
    return NextResponse.json(body, { status, headers: NO_STORE });
  }
}
