import 'server-only';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseReleaseNotes, type ParsedRelease } from './notes';

export interface ReleaseEntry extends ParsedRelease {
  /** YYYY-MM-DD, from the file name. */
  id: string;
}

export const RELEASES_DIR = join(process.cwd(), 'docs', 'releases');
const FILE = /^(\d{4}-\d{2}-\d{2})\.md$/;
const MAX_RELEASES = 26;

/** Release notes written by `yarn release:notes --write`, newest first. */
export async function loadReleases(
  dir: string = RELEASES_DIR
): Promise<ReleaseEntry[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const ids = names
    .map((name) => FILE.exec(name)?.[1])
    .filter((id): id is string => Boolean(id))
    .sort()
    .reverse()
    .slice(0, MAX_RELEASES);
  return Promise.all(
    ids.map(async (id) => ({
      id,
      ...parseReleaseNotes(await readFile(join(dir, `${id}.md`), 'utf8')),
    }))
  );
}
