import { prisma } from '@/app/db';
import { QueryCache, withCaching } from '@/lib/performance/cacheManager';
import { getResourceViewer, hasSessionCookie } from '@/lib/resources/access';
import { apiError } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import { createResourceSchema } from '@/lib/resources/requestSchemas';
import { SecurityMiddleware } from '@/lib/security/securityMiddleware';
import { auth } from '@clerk/nextjs/server';
import { NextRequest } from 'next/server';

// Cache resources for 5 minutes (300 seconds)
const RESOURCES_CACHE_TTL = 300;

export const GET = withCaching(
  async (request: NextRequest) => {
    try {
      const { userId } = await auth();

      // Parse query parameters
      const url = new URL(request.url);
      const search = (url.searchParams.get('search') || '').slice(0, 100);
      const type = url.searchParams.get('type') || '';
      const category = url.searchParams.get('category') || '';
      const ageGroup = url.searchParams.get('ageGroup') || '';
      const isFree = url.searchParams.get('isFree');
      const isFeatured = url.searchParams.get('isFeatured');
      // Bounded pagination: 0/invalid limit means "up to MAX_LIMIT".
      const MAX_LIMIT = 200;
      const rawLimit = parseInt(url.searchParams.get('limit') || '0', 10);
      const limit =
        Number.isFinite(rawLimit) && rawLimit > 0
          ? Math.min(rawLimit, MAX_LIMIT)
          : MAX_LIMIT;
      const rawOffset = parseInt(url.searchParams.get('offset') || '0', 10);
      const offset =
        Number.isFinite(rawOffset) && rawOffset > 0 ? rawOffset : 0;

      // Build where clause
      const where: any = {
        isPublished: true,
      };

      if (search) {
        where.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { tags: { has: search } },
        ];
      }

      if (type) {
        where.type = type;
      }

      if (category) {
        where.category = category;
      }

      if (ageGroup) {
        where.ageGroup = ageGroup;
      }

      if (isFree !== null) {
        where.isFree = isFree === 'true';
      }

      if (isFeatured !== null) {
        where.isFeatured = isFeatured === 'true';
      }

      // Use QueryCache to cache database queries
      const cacheKey = `resources:${JSON.stringify(where)}:${limit}:${offset}`;
      const resources = await QueryCache.get(
        cacheKey,
        async () => {
          return await prisma.resource.findMany({
            where,
            select: {
              id: true,
              title: true,
              description: true,
              type: true,
              category: true,
              ageGroup: true,
              duration: true,
              fileSize: true,
              downloadCount: true,
              viewCount: true,
              rating: true,
              tags: true,
              downloadUrl: true,
              viewUrl: true,
              thumbnailUrl: true,
              isFree: true,
              isFeatured: true,
              slug: true,
              createdAt: true,
              updatedAt: true,
              createdBy: {
                select: {
                  id: true,
                  fullName: true,
                },
              },
            },
            orderBy: [
              { isFeatured: 'desc' },
              { downloadCount: 'desc' },
              { createdAt: 'desc' },
            ],
            take: limit,
            skip: offset,
          });
        },
        RESOURCES_CACHE_TTL
      );

      // Get total count for pagination
      const totalCount = await prisma.resource.count({ where });

      const { isAdmin } = await getResourceViewer();

      return SecurityMiddleware.createSecureResponse({
        success: true,
        // Premium file URLs only for admins (dashboard editing). Everyone
        // else downloads premium files through the gated routes.
        data: isAdmin
          ? resources
          : resources.map((r) =>
              r.isFree ? r : { ...r, downloadUrl: null, viewUrl: null }
            ),
        pagination: {
          total: totalCount,
          limit,
          offset,
          hasMore: offset + limit < totalCount,
        },
        cached: true,
      });
    } catch (error) {
      logger.error('resources', 'Failed to fetch resources', error);
      return SecurityMiddleware.createErrorResponse(
        'Failed to fetch resources',
        500
      );
    }
  },
  {
    ttl: RESOURCES_CACHE_TTL,
    keyGenerator: (req) => {
      const url = new URL(req.url);
      return `resources:${url.searchParams.toString()}`;
    },
    // Only anonymous (identical, stripped) responses are shared via cache.
    skipCache: hasSessionCookie,
  }
);

export const POST = async (request: NextRequest) => {
  try {
    // Apply security middleware
    const securityResult = await SecurityMiddleware.apply(request, {
      requireAuth: true,
      requireCSRF: true,
      rateLimitType: 'general',
    });

    if (!securityResult.success) {
      return securityResult.response!;
    }

    const { userId } = await auth();
    if (!userId) {
      return SecurityMiddleware.createErrorResponse(
        'Authentication required',
        401
      );
    }

    // Get user from database
    const user = await prisma.user.findUnique({
      where: { clerkUserId: userId },
      select: { id: true, role: true },
    });

    if (!user) {
      return SecurityMiddleware.createErrorResponse('User not found', 404);
    }

    // Check if user has permission to create resources
    if (user.role !== 'ADMIN') {
      return SecurityMiddleware.createErrorResponse(
        'Insufficient permissions',
        403
      );
    }

    // Validation replaces the old character stripping (validateInput): text
    // is stored as typed; URLs must be http(s) or a site path.
    const parsed = createResourceSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return apiError('Dados do recurso inválidos.', 400, {
        noStore: true,
        fields: parsed.error.flatten().fieldErrors,
      });
    }
    const {
      title,
      description,
      type,
      category,
      ageGroup,
      duration,
      fileSize,
      tags,
      downloadUrl,
      viewUrl,
      thumbnailUrl,
      isFree,
      isPublished,
      isFeatured,
    } = parsed.data;

    // Create resource
    const resource = await prisma.resource.create({
      data: {
        title,
        description,
        type,
        category,
        ageGroup,
        duration,
        fileSize,
        tags,
        downloadUrl,
        viewUrl,
        thumbnailUrl,
        isFree,
        isPublished,
        isFeatured,
        createdById: user.id,
      },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        category: true,
        ageGroup: true,
        duration: true,
        fileSize: true,
        downloadCount: true,
        viewCount: true,
        rating: true,
        tags: true,
        downloadUrl: true,
        viewUrl: true,
        thumbnailUrl: true,
        isFree: true,
        isFeatured: true,
        createdAt: true,
        updatedAt: true,
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    // Clear cache
    await QueryCache.clear();

    return SecurityMiddleware.createSecureResponse({
      success: true,
      data: resource,
      message: 'Resource created successfully',
    });
  } catch (error) {
    logger.error('resources', 'Failed to create resource', error);
    return SecurityMiddleware.createErrorResponse(
      'Failed to create resource',
      500
    );
  }
};
