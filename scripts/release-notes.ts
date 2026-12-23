/**
 * Draft release notes from git commit subjects. Nothing is invented.
 *
 *   yarn release:notes                  print notes since the last v* tag
 *   yarn release:notes --since <ref>    choose the start (needed before the first tag)
 *   yarn release:notes --write          save to docs/releases/<date>.md
 *   yarn release:notes --all            whole history (first release only)
 *   yarn release:notes --until <ref>    end at a ref instead of HEAD
 *   yarn release:notes --version 0.1    label the release (tag v0.1)
 *   yarn release:notes --date 2026-12-17
 *
 * The script never creates tags or commits; it prints the tag command.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderNotes, type RawCommit } from '../lib/release/notes';

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

function lastTag(): string | undefined {
  try {
    return git('describe', '--tags', '--abbrev=0', '--match', 'v*');
  } catch {
    return undefined;
  }
}

const all = process.argv.includes('--all');
const since = all ? undefined : (flag('since') ?? lastTag());
if (!all && !since) {
  console.error(
    'No v* tag found. Pass --since <ref> (a commit or tag), or --all for the whole history.'
  );
  process.exit(1);
}
const untilRef = flag('until') ?? 'HEAD';

const today = new Date();
const localDate = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, '0'),
  String(today.getDate()).padStart(2, '0'),
].join('-');
const date = flag('date') ?? localDate;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error('--date must be YYYY-MM-DD.');
  process.exit(1);
}

const version = flag('version');
if (version && !/^\d+(\.\d+){1,2}$/.test(version)) {
  console.error('--version must look like 0.1 or 0.1.2.');
  process.exit(1);
}

const SEP = '\u001f';
const log = git(
  'log',
  '--no-merges',
  `--format=%h${SEP}%s`,
  since ? `${since}..${untilRef}` : untilRef
);
const commits: RawCommit[] = log
  ? log.split('\n').map((line) => {
      const [hash, subject] = line.split(SEP);
      return { hash, subject };
    })
  : [];

const until = git('rev-parse', '--short', `${untilRef}^{commit}`);
const notes = renderNotes(commits, { date, since, until, version });

if (process.argv.includes('--write')) {
  const dir = join(process.cwd(), 'docs', 'releases');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const file = join(dir, `${date}.md`);
  writeFileSync(file, notes);
  console.log(`Wrote ${file}`);
} else {
  process.stdout.write(notes);
}

console.log(
  `\nAfter reviewing, tag the release: git tag ${version ? `v${version}` : `v${date.replaceAll('-', '.')}`} ${until}`
);
