/**
 * @jest-environment node
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

jest.mock('server-only', () => ({}));

import { loadReleases } from '@/lib/release/load';

describe('loadReleases', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'releases-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('returns releases newest first and ignores other files', async () => {
    await writeFile(join(dir, '2026-12-03.md'), '# Release 2026-12-03\n');
    await writeFile(join(dir, '2026-12-17.md'), '# Release 2026-12-17\n');
    await writeFile(join(dir, 'README.md'), '# not a release\n');

    const releases = await loadReleases(dir);
    expect(releases.map((r) => r.id)).toEqual(['2026-12-17', '2026-12-03']);
    expect(releases[0].title).toBe('Release 2026-12-17');
  });

  it('returns an empty list when the folder does not exist', async () => {
    expect(await loadReleases(join(dir, 'missing'))).toEqual([]);
  });
});
