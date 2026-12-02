// Client-safe constants for the access rules (lib/access.ts imports Prisma
// and can't be bundled into client components).

/**
 * Number of free activities: the ones marked "Grátis", open to every account.
 * Not a monthly allowance; an admin may swap which ones for a given month
 * (lib/access.ts).
 */
export const FREE_SAMPLE_COUNT = 2;

/** Phoneme of the default free samples (months without an admin choice).
 * Must match Activity.phoneme (uppercase). */
export const FREE_DEFAULT_PHONEME = 'S';
