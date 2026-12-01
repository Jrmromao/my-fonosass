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

const readBytes = async (file: File): Promise<Uint8Array> =>
  new Uint8Array(
    typeof file.arrayBuffer === 'function'
      ? await file.arrayBuffer()
      : await new Response(file).arrayBuffer()
  );

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

/**
 * For each file, the index of an earlier file with exactly the same
 * content, or null. Only same-size files are read and compared, so picking
 * distinct pages costs nothing. Names don't matter: "logo.png" twice with
 * different content is two pages; the same bytes under two names is a copy.
 */
export async function findIdenticalPages(
  files: File[]
): Promise<(number | null)[]> {
  const bytes = new Map<number, Uint8Array>();
  const read = async (i: number) => {
    let b = bytes.get(i);
    if (!b) {
      b = await readBytes(files[i]);
      bytes.set(i, b);
    }
    return b;
  };

  const copies: (number | null)[] = [];
  for (let i = 0; i < files.length; i += 1) {
    let original: number | null = null;
    for (let j = 0; j < i && original === null; j += 1) {
      if (copies[j] !== null) continue; // compare against originals only
      if (files[j].size !== files[i].size) continue;
      if (files[j].type !== files[i].type) continue;
      if (sameBytes(await read(j), await read(i))) original = j;
    }
    copies.push(original);
  }
  return copies;
}
