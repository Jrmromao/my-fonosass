import { z } from 'zod';

export const ISSUE_CATEGORIES = ['PROBLEMA', 'SUGESTAO', 'DUVIDA'] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const ISSUE_CATEGORY_LABELS: Record<IssueCategory, string> = {
  PROBLEMA: 'Algo não está funcionando',
  SUGESTAO: 'Sugestão',
  DUVIDA: 'Dúvida',
};

export const ISSUE_MESSAGE_MIN = 10;
export const ISSUE_MESSAGE_MAX = 2000;

export const issueReportSchema = z.object({
  category: z.enum(ISSUE_CATEGORIES),
  message: z.string().trim().min(ISSUE_MESSAGE_MIN).max(ISSUE_MESSAGE_MAX),
  /** Path of the page the user was on (never a full URL, no query string). */
  pagePath: z
    .string()
    .trim()
    .max(300)
    .regex(/^\/[^?#\s]*$/)
    .optional(),
});

export type IssueReportInput = z.infer<typeof issueReportSchema>;
