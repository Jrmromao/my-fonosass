/**
 * Activity page upload limits, shared by the create dialog and the server
 * actions (lib/actions/activity.action.ts).
 *
 * Pages are sent one request each because Vercel caps a request body at
 * ~4.5 MB (serverActions.bodySizeLimit is '4mb' in next.config.js). The
 * per-page cap leaves room for the multipart overhead.
 */
export const MAX_ACTIVITY_PAGES = 10;
export const MAX_PAGE_BYTES = 4 * 1024 * 1024 - 64 * 1024;
export const MAX_PAGE_LABEL = '4 MB';

/** Page order = file name order, numeric-aware ("pagina-2" < "pagina-10"). */
export function sortPagesByName<T extends { name: string }>(files: T[]): T[] {
  return [...files].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR', {
      numeric: true,
      sensitivity: 'base',
    })
  );
}

export const ACCEPTED_PAGE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
];
/** For <input type="file" accept>. */
export const ACCEPTED_PAGE_EXTENSIONS = '.pdf,.png,.jpg,.jpeg';

export const formatPageSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Why this file can't be a page, or null when it can. */
export function pageFileError(file: File): string | null {
  if (!ACCEPTED_PAGE_TYPES.includes(file.type)) {
    return `"${file.name}" não é PDF, PNG ou JPG.`;
  }
  if (file.size > MAX_PAGE_BYTES) {
    return `"${file.name}" tem ${formatPageSize(file.size)}. Cada página pode ter até ${MAX_PAGE_LABEL}.`;
  }
  return null;
}

/**
 * First problem with a set of new pages, or null when they can be sent.
 * existingPages: pages the activity keeps (0 for a new activity).
 */
export function newPagesError(files: File[], existingPages = 0): string | null {
  const total = existingPages + files.length;
  if (total > MAX_ACTIVITY_PAGES) {
    return existingPages > 0
      ? `Cada atividade pode ter até ${MAX_ACTIVITY_PAGES} páginas (ficariam ${total}).`
      : `Escolha até ${MAX_ACTIVITY_PAGES} páginas (você escolheu ${total}).`;
  }
  for (const file of files) {
    const problem = pageFileError(file);
    if (problem) return problem;
  }
  return null;
}
