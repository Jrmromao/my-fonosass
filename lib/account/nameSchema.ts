import { z } from 'zod';

/** Full name rules, shared by the profile form (client) and the API (server). */
export const fullNameSchema = z.string().trim().min(2).max(100);
