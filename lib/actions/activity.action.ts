'use server';

import { prisma } from '@/app/db';
import { requireAdmin } from '@/lib/activities/approval';
import PDFService from '@/services/PDFService';
import S3Service from '@/services/S3Service';
import { findCategory } from '@/lib/activityCategories';
import {
  PLACEHOLDER_DESCRIPTION,
  placeholderTitle,
} from '@/lib/activities/batch';
import { isWatermarkableImage, watermarkImage } from '@/lib/images/watermark';
import { PHONEMES } from '@/lib/phonemes';
import { $Enums, ActivityType as ActivityTypeEnum } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import ActivityType = $Enums.ActivityType;

const s3Service = S3Service.getInstance();

/**
 * Public-safe projection of an activity file. Never exposes `s3Key`/`s3Url`
 * (private bucket keys) or uploader ids (OWASP 2026-12-25, H3).
 */
const PUBLIC_FILE_SELECT = {
  id: true,
  name: true,
  fileType: true,
  sizeInBytes: true,
} as const;
const pdfService = PDFService.getInstance();

// Validation schemas
const activitySchema = z.object({
  name: z.string().min(2, 'Name is required'),
  description: z.string().min(10, 'Description is required'),
  type: z.enum(['SPEECH', 'LANGUAGE', 'COGNITIVE', 'MOTOR', 'SOCIAL', 'OTHER']),
  isPublic: z.boolean().default(true),
  files: z.array(z.instanceof(File)).optional(),
  categoryIds: z.array(z.string()).optional(),
});

type ActivityFormData = z.infer<typeof activitySchema>;

type ActivityInput = {
  name: string;
  description: string;
  type: 'SPEECH' | 'LANGUAGE' | 'COGNITIVE' | 'MOTOR' | 'SOCIAL' | 'OTHER';
  isPublic: boolean;
  files: File[];
};

/**
 * Create a new activity
 */

import {
  batchUploadRateLimiter,
  fileUploadRateLimiter,
  validateFile,
  validateFileContentAsync,
} from '@/lib/security/fileValidation';
import { sanitizeHtml, sanitizeInput } from '@/lib/security/inputValidation';
import { uploadActivityPage } from '@/lib/activities/pages';
import { MAX_ACTIVITY_PAGES } from '@/lib/activities/uploadLimits';
import { Buffer } from 'buffer';
import fs from 'fs/promises';
import path from 'path';
import { logger } from '@/lib/logger';

// Define ActivityType for type safety

/**
 * Create a new activity (metadata only) as a DRAFT owned by the caller.
 *
 * Pages are uploaded afterwards, one request each, with addActivityPage, and
 * the draft then enters review with submitActivityForReview. One request per
 * page keeps every body under Vercel's ~4.5 MB cap, so an activity can have
 * up to MAX_ACTIVITY_PAGES pages. Drafts are not public and cannot be
 * published without review.
 */
export async function createActivity(formData: FormData) {
  try {
    // Only admins publish content; everyone else would upload to S3 and fill
    // the review queue.
    let userId: string;
    let dbUserId: string;
    try {
      ({ userId, dbUserId } = await requireAdmin());
    } catch {
      return { success: false, error: 'Você não tem permissão para isso.' };
    }

    // Extract and sanitize data from FormData
    const name = sanitizeInput(formData.get('name') as string, 100);
    const description = sanitizeHtml(formData.get('description') as string);
    const category = findCategory(formData.get('category') as string);
    const rawPhoneme = sanitizeInput(
      (formData.get('phoneme') as string) || '',
      50
    );

    if (!category) {
      return { success: false, error: 'Escolha a categoria da atividade.' };
    }
    // Only "Fonema" activities carry a phoneme; the others are found by type.
    const phoneme = category.requiresPhoneme ? rawPhoneme : '';
    if (category.requiresPhoneme && !PHONEMES.includes(phoneme)) {
      return { success: false, error: 'Escolha o fonema da atividade.' };
    }
    const type = category.type;

    // The type comes from a <select> but must still be checked server-side.
    const enums = z
      .object({ type: z.nativeEnum(ActivityTypeEnum) })
      .safeParse({ type });
    if (!enums.success) {
      return { success: false, error: 'Dados da atividade inválidos.' };
    }

    // Validate required fields
    if (!name || name.length < 3) {
      return { success: false, error: 'Nome deve ter pelo menos 3 caracteres' };
    }

    if (!description || description.length < 10) {
      return {
        success: false,
        error: 'Descrição deve ter pelo menos 10 caracteres',
      };
    }

    // One count per activity (its pages follow in separate requests).
    const rateLimitCheck = fileUploadRateLimiter.canUpload(userId);
    if (!rateLimitCheck.allowed) {
      return { success: false, error: rateLimitCheck.error };
    }

    const activity = await prisma.activity.create({
      data: {
        name,
        description,
        phoneme,
        type: type as ActivityType,
        createdBy: { connect: { id: dbUserId } },
        // A draft until its pages are in; never auto-published.
        status: 'DRAFT',
        isPublic: false,
      },
    });

    return { success: true, activity };
  } catch (error) {
    logger.error('activity-action', 'Error creating activity', error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : 'Failed to create activity',
    };
  }
}

/**
 * One activity of a batch: a draft with placeholder metadata, to be completed
 * in Revisão. Its pages and the submit follow, as for createActivity.
 */
export async function createBatchActivity(formData: FormData) {
  try {
    let userId: string;
    let dbUserId: string;
    try {
      ({ userId, dbUserId } = await requireAdmin());
    } catch {
      return { success: false, error: 'Você não tem permissão para isso.' };
    }

    const fileName = sanitizeInput(
      (formData.get('fileName') as string) || '',
      200
    );
    if (!fileName) return { success: false, error: 'Arquivo ausente.' };
    const category = findCategory(formData.get('category') as string);

    const rateLimit = batchUploadRateLimiter.canUpload(userId);
    if (!rateLimit.allowed) return { success: false, error: rateLimit.error };

    const activity = await prisma.activity.create({
      data: {
        name: placeholderTitle(fileName),
        description: PLACEHOLDER_DESCRIPTION,
        type: (category?.type ?? 'OTHER') as ActivityType,
        phoneme: '',
        createdBy: { connect: { id: dbUserId } },
        status: 'DRAFT',
        isPublic: false,
        fromBatch: true,
      },
      select: { id: true },
    });
    return { success: true, activity };
  } catch (error) {
    logger.error('activity-action', 'Error creating batch activity', error);
    return { success: false, error: 'Não foi possível criar a atividade.' };
  }
}

const activityIdSchema = z.string().min(1).max(64);

/**
 * The caller's own new draft (not reviewed yet): the only activity pages can
 * be added to or that can be submitted from the create dialog.
 */
async function findOwnNewDraft(activityId: unknown, dbUserId: string) {
  const id = activityIdSchema.safeParse(activityId);
  if (!id.success) return null;
  return prisma.activity.findFirst({
    where: {
      id: id.data,
      createdById: dbUserId,
      status: 'DRAFT',
      reviewedAt: null,
    },
    select: { id: true, _count: { select: { files: true } } },
  });
}

/**
 * Add one page (PDF, PNG or JPG) to the caller's new draft. Called once per
 * page, in page order, by the create dialog. FormData: activityId, file.
 */
export async function addActivityPage(formData: FormData) {
  try {
    let dbUserId: string;
    try {
      ({ dbUserId } = await requireAdmin());
    } catch {
      return { success: false, error: 'Você não tem permissão para isso.' };
    }

    const activity = await findOwnNewDraft(
      formData.get('activityId'),
      dbUserId
    );
    if (!activity) {
      return { success: false, error: 'Atividade não encontrada.' };
    }
    if (activity._count.files >= MAX_ACTIVITY_PAGES) {
      return {
        success: false,
        error: `Cada atividade pode ter até ${MAX_ACTIVITY_PAGES} páginas.`,
      };
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return { success: false, error: 'Arquivo ausente.' };
    }

    const result = await uploadActivityPage({
      activityId: activity.id,
      file,
      uploadedById: dbUserId,
    });
    if (!result.ok) return { success: false, error: result.error };

    return { success: true };
  } catch (error) {
    logger.error('activity-action', 'Error adding activity page', error);
    return { success: false, error: 'Não foi possível enviar a página.' };
  }
}

/** Move the caller's new draft into the review queue once its pages are in. */
export async function submitActivityForReview(activityId: string) {
  try {
    let dbUserId: string;
    try {
      ({ dbUserId } = await requireAdmin());
    } catch {
      return { success: false, error: 'Você não tem permissão para isso.' };
    }

    const activity = await findOwnNewDraft(activityId, dbUserId);
    if (!activity) {
      return { success: false, error: 'Atividade não encontrada.' };
    }

    // DRAFT -> PENDING_REVIEW (lib/activities/approval.ts); conditional on
    // the status so a concurrent change is not overwritten.
    const updated = await prisma.activity.updateMany({
      where: { id: activity.id, status: 'DRAFT', reviewedAt: null },
      data: { status: 'PENDING_REVIEW' },
    });
    if (updated.count !== 1) {
      return { success: false, error: 'Atividade não encontrada.' };
    }

    revalidatePath('/activities');
    revalidatePath('/painel/biblioteca');
    return { success: true };
  } catch (error) {
    logger.error(
      'activity-action',
      'Error submitting activity for review',
      error
    );
    return { success: false, error: 'Não foi possível enviar para revisão.' };
  }
}
// Separate function for file uploads to avoid serialization issues
// async function uploadActivityFiles(activityId: string, files: File[], userId: string) {
//     if (!files || !Array.isArray(files) || files.length === 0) return;
//
//     try {
//         await Promise.all(
//             files.map(async (file) => {
//                 const buffer = Buffer.from(await file.arrayBuffer());
//                 const s3Result = await s3Service.uploadFile(
//                     "activities",
//                     `${activityId}/${file.name}`,
//                     buffer,
//                     file.type
//                 );
//
//                 const user = await prisma.user.findUnique({
//                     where: { clerkUserId: userId },
//                 });
//
//                 if (!user) throw new Error("User not found");
//
//                 await prisma.activityFile.create({
//                     data: {
//                         activityId: activityId,
//                         name: file.name,
//                         s3Key: `activities/${activityId}/${file.name}`,
//                         s3Url: s3Result.Location || "",
//                         fileType: file.type,
//                         sizeInBytes: buffer.length,
//                         uploadedById: user.id,
//                     },
//                 });
//             })
//         );
//     } catch (error) {
//         console.error("Error uploading files:", error);
//         throw error;
//     }
// }

/**
 * Get activities with filtering and pagination
 */
export async function getActivities({
  page = 1,
  limit = 10,
  type,
  categoryId,
  searchTerm,
}: {
  page?: number;
  limit?: number;
  type?: string;
  categoryId?: string;
  searchTerm?: string;
}) {
  try {
    // Build filter conditions: only published, public activities.
    const where: any = { isPublic: true, status: 'PUBLISHED' };

    if (type) where.type = type;
    if (searchTerm) {
      where.OR = [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { description: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }
    if (categoryId) {
      where.categories = { some: { id: categoryId } };
    }

    // Count total for pagination
    const total = await prisma.activity.count({ where });

    // Fetch activities with pagination
    const activities = await prisma.activity.findMany({
      where,
      include: {
        files: { take: 1, select: PUBLIC_FILE_SELECT }, // first file for thumbnail
        categories: true,
        createdBy: { select: { fullName: true } },
      },
      take: limit,
      skip: (page - 1) * limit,
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      activities,
      pagination: {
        total,
        pages: Math.ceil(total / limit),
        page,
        limit,
      },
    };
  } catch (error) {
    logger.error('activity-action', 'Error fetching activities', error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : 'Failed to fetch activities',
    };
  }
}

/**
 * Update an existing activity
 */
// export async function updateActivity(id: string, formData: ActivityFormData) {
//     try {
//         // Validate user authentication
//         const { userId } = await auth();
//         if (!userId) {
//             throw new Error("Unauthorized");
//         }
//
//         // Check if activity exists and user has permission
//         const activity = await prisma.activity.findUnique({
//             where: { id },
//             include: { createdBy: true },
//         });
//
//         if (!activity) {
//             throw new Error("Activity not found");
//         }
//
//         if (activity.createdBy.clerkUserId !== userId) {
//             throw new Error("You don't have permission to update this activity");
//         }
//
//         // Validate form data
//         const validatedData = activitySchema.parse(formData);
//
//         // Update activity
//         const updatedActivity = await prisma.activity.update({
//             where: { id },
//             data: {
//                 name: validatedData.name,
//                 description: validatedData.description,
//                 // type: validatedData.type,
//                 // difficulty: validatedData.difficulty,
//                 // ageRange: validatedData.ageRange,
//                 isPublic: validatedData.isPublic,
//                 categories: validatedData.categoryIds
//                     ? {
//                         set: [], // Clear existing categories
//                         connect: validatedData.categoryIds.map((id) => ({ id })),
//                     }
//                     : undefined,
//             },
//         });
//
//         // Upload new files if any
//         if (validatedData.files && validatedData.files.length > 0) {
//             await Promise.all(
//                 validatedData.files.map(async (file) => {
//                     const buffer = Buffer.from(await file.arrayBuffer());
//                     const s3Result = await s3Service.uploadFile(
//                         "activities",
//                         `${activity.id}/${file.name}`,
//                         buffer,
//                         file.type
//                     );
//
//                     // Create file record in database
//                     await prisma.activityFile.create({
//                         data: {
//                             activityId: activity.id,
//                             name: file.name,
//                             s3Key: `activities/${activity.id}/${file.name}`,
//                             s3Url: s3Result.Location || "",
//                             fileType: file.type,
//                             sizeInBytes: buffer.length,
//                             uploadedById: (
//                                 await prisma.user.findUnique({
//                                     where: { clerkUserId: userId },
//                                 })
//                             )?.id as string,
//                         },
//                     });
//                 })
//             );
//         }
//
//         revalidatePath(`/activities/${id}`);
//         revalidatePath("/activities");
//
//         return { success: true, activity: updatedActivity };
//     } catch (error) {
//         console.error("Error updating activity:", error);
//         return {
//             success: false,
//             error: error instanceof Error ? error.message : "Failed to update activity"
//         };
//     }
// }

export interface GetActivitiesByPhonemeParams {
  phoneme?: string;
  type?: keyof typeof ActivityType;
  includePrivate?: boolean;
  limit?: number;
  cursor?: string;
  categoryIds?: string[];
  types?: ActivityType[];
}

export async function getActivitiesByPhoneme({
  phoneme,
  limit = 10,
  cursor,
  categoryIds = [],
  types = [],
}: GetActivitiesByPhonemeParams) {
  try {
    if (!phoneme) {
      return {
        items: [],
        nextCursor: null,
      };
    }

    // Published, public activities only (OWASP 2026-12-25, H3).
    const where: any = { phoneme, status: 'PUBLISHED', isPublic: true };

    // Add optional filters
    if (categoryIds.length > 0) {
      where.categories = {
        some: {
          categoryId: {
            in: categoryIds,
          },
        },
      };
    }

    if (types.length > 0) {
      where.type = {
        in: types,
      };
    }

    // If cursor is provided, fetch items after that cursor
    if (cursor) {
      where.id = {
        gt: cursor,
      };
    }

    // Query activities
    const items = await prisma.activity.findMany({
      where,
      take: limit + 1, // Fetch one more to determine if there are more items
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        files: { select: PUBLIC_FILE_SELECT },
      },
    });

    // Check if there are more items
    let nextCursor: string | null = null;
    if (items.length > limit) {
      const nextItem = items.pop();
      nextCursor = nextItem?.id ?? null;
    }

    return {
      items,
      nextCursor,
    };
  } catch (error) {
    logger.error(
      'activity-action',
      'Failed to fetch activities by phoneme',
      error
    );
    throw new Error('Failed to fetch activities by phoneme');
  }
}

export async function getActivitiesByType({
  type,
  limit = 10,
  cursor,
  categoryIds = [],
  types = [],
}: GetActivitiesByPhonemeParams) {
  try {
    if (!type) {
      return {
        items: [],
        nextCursor: null,
      };
    }

    // Published, public activities only (OWASP 2026-12-25, H3).
    const where: any = {
      type: type as ActivityType,
      status: 'PUBLISHED',
      isPublic: true,
    };

    // Add optional filters
    if (categoryIds.length > 0) {
      where.categories = {
        some: {
          categoryId: {
            in: categoryIds,
          },
        },
      };
    }

    if (types.length > 0) {
      where.type = {
        in: types,
      };
    }

    // If cursor is provided, fetch items after that cursor
    if (cursor) {
      where.id = {
        gt: cursor,
      };
    }

    // Query activities
    const items = await prisma.activity.findMany({
      where,
      take: limit + 1, // Fetch one more to determine if there are more items
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        files: { select: PUBLIC_FILE_SELECT },
      },
    });

    // Check if there are more items
    let nextCursor: string | null = null;
    if (items.length > limit) {
      const nextItem = items.pop();
      nextCursor = nextItem?.id ?? null;
    }

    return {
      items,
      nextCursor,
    };
  } catch (error) {
    logger.error(
      'activity-action',
      'Failed to fetch activities by type',
      error
    );
    throw new Error('Failed to fetch activities by type');
  }
}

// get activities by type
// export async function getActivitiesByType(type: string) {
//     try {
//
//
//         const activities = await prisma.activity.findMany({
//             where: { type: type as ActivityType },
//             include: {
//                 files: true,
//             },
//         })
//
//         return activities
//     } catch (error) {
//         console.error("Failed to fetch activities by type:", error)
//         throw new Error("Failed to fetch activities by type")
//     }
// }

/**
 * Get activity categories
 */
export async function getActivityCategories() {
  try {
    const categories = await prisma.activityCategory.findMany({
      orderBy: { name: 'asc' },
    });

    return { success: true, categories };
  } catch (error) {
    logger.error('activity-action', 'Error fetching categories', error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : 'Failed to fetch categories',
    };
  }
}
