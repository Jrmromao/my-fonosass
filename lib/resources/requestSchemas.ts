import { ResourceType } from '@prisma/client';
import { z } from 'zod';

// Request bodies of the resource API routes (create, update, rate).
// Validation instead of character stripping: text is stored as typed (quotes,
// hyphens and accents intact). Prisma parameterizes queries, React escapes
// output, and JSON-LD goes through safeJsonLd. The real XSS risk in these
// fields is URLs, so they must be http(s) or a site path.

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).nullish();

/** https://..., http://... or a site path "/..." (not "//host"). */
export const safeUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) => {
      if (/^\/(?!\/)/.test(value)) return true;
      try {
        const { protocol } = new URL(value);
        return protocol === 'https:' || protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Use um endereço que comece com https:// ou /.' }
  );

const tags = z.array(text(50)).max(30);

const resourceFields = {
  title: text(200),
  description: text(2000),
  type: z.enum(ResourceType),
  category: text(100),
  ageGroup: text(100),
  duration: optionalText(50),
  fileSize: optionalText(50),
  tags,
  downloadUrl: safeUrl,
  viewUrl: safeUrl,
  thumbnailUrl: safeUrl.nullish(),
  isFree: z.boolean(),
  isPublished: z.boolean(),
  isFeatured: z.boolean(),
};

export const createResourceSchema = z
  .object({
    ...resourceFields,
    tags: tags.default([]),
    isFree: z.boolean().default(true),
    isPublished: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
  })
  .strict();

/** Every field optional; unknown fields are refused. */
export const updateResourceSchema = z.object(resourceFields).partial().strict();

export const rateResourceSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: optionalText(1000),
  })
  .strict();

export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
