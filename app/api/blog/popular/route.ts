import { prisma } from '@/app/db';
import { getAllPosts } from '@/lib/blog';
import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { logger } from '@/lib/logger';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).catch(10),
  sortBy: z.enum(['views', 'likes', 'engagement']).catch('views'),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const { limit, sortBy } = querySchema.parse({
      limit: searchParams.get('limit') ?? undefined,
      sortBy: searchParams.get('sortBy') ?? undefined,
    });

    const orderBy: Prisma.BlogPostOrderByWithRelationInput[] =
      sortBy === 'likes'
        ? [{ likeCount: 'desc' }]
        : [{ viewCount: 'desc' }, { likeCount: 'desc' }];

    // Titles come from the markdown files: the tracking table only stores a
    // title generated from the slug (no accents). Rows for posts that no
    // longer exist (deleted or merged) are skipped.
    const postsBySlug = new Map(getAllPosts().map((post) => [post.slug, post]));

    const rows = await prisma.blogPost.findMany({
      where: { slug: { in: [...postsBySlug.keys()] } },
      orderBy,
      take: limit,
      select: {
        id: true,
        slug: true,
        viewCount: true,
        likeCount: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const posts = rows.map((row) => ({
      ...row,
      title: postsBySlug.get(row.slug)?.title ?? row.slug,
      // Engagement = views + likes × 2.
      engagementScore: row.viewCount + row.likeCount * 2,
    }));

    if (sortBy === 'engagement') {
      posts.sort((a, b) => b.engagementScore - a.engagementScore);
    }

    return NextResponse.json({ success: true, posts, total: posts.length });
  } catch (error) {
    logger.error('popular', 'Error fetching popular posts', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch popular posts' },
      { status: 500 }
    );
  }
}
