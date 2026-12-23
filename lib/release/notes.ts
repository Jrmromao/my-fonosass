// Release notes built only from commit subjects: nothing is written by hand
// or inferred. Pure functions, so they are easy to test; the CLI is
// scripts/release-notes.ts.

export interface RawCommit {
  hash: string;
  subject: string;
}

export interface ParsedCommit {
  hash: string;
  type: string;
  scope: string | null;
  breaking: boolean;
  /** Subject without the "type(scope):" prefix and the trailing "(#123)". */
  text: string;
  pr: string | null;
}

export type SectionId = 'features' | 'fixes' | 'improvements' | 'internal';

export const SECTION_TITLES: Record<SectionId, string> = {
  features: 'Novidades',
  fixes: 'Correções',
  improvements: 'Melhorias',
  internal: 'Interno',
};

const SECTION_ORDER: SectionId[] = [
  'features',
  'improvements',
  'fixes',
  'internal',
];

const TYPE_TO_SECTION: Record<string, SectionId> = {
  feat: 'features',
  fix: 'fixes',
  perf: 'improvements',
  refactor: 'improvements',
  copy: 'improvements',
};

const CONVENTIONAL = /^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/;
const TRAILING_PR = /\s*\(#(\d+)\)\s*$/;

export function parseCommit(commit: RawCommit): ParsedCommit {
  const match = CONVENTIONAL.exec(commit.subject.trim());
  const rawText = match ? match[4] : commit.subject.trim();
  const pr = TRAILING_PR.exec(rawText)?.[1] ?? null;
  return {
    hash: commit.hash,
    type: match ? match[1].toLowerCase() : 'other',
    scope: match?.[2] ?? null,
    breaking: Boolean(match?.[3]),
    text: rawText.replace(TRAILING_PR, ''),
    pr,
  };
}

export function sectionFor(commit: ParsedCommit): SectionId {
  return TYPE_TO_SECTION[commit.type] ?? 'internal';
}

export function groupCommits(
  commits: ParsedCommit[]
): Record<SectionId, ParsedCommit[]> {
  const groups: Record<SectionId, ParsedCommit[]> = {
    features: [],
    fixes: [],
    improvements: [],
    internal: [],
  };
  for (const commit of commits) groups[sectionFor(commit)].push(commit);
  return groups;
}

function renderLine(commit: ParsedCommit): string {
  const scope = commit.scope ? `**${commit.scope}:** ` : '';
  const breaking = commit.breaking ? '**BREAKING** ' : '';
  const ref = commit.pr ? `#${commit.pr}` : commit.hash;
  return `- ${breaking}${scope}${commit.text} (${ref})`;
}

export interface RenderOptions {
  /** YYYY-MM-DD, used in the title. */
  date: string;
  /** Git ref the range starts at (exclusive). Omit for the whole history. */
  since?: string;
  /** Short hash the range ends at (inclusive). */
  until: string;
  /** Release version without the "v", e.g. "0.1". */
  version?: string;
}

export function renderNotes(
  commits: RawCommit[],
  { date, since, until, version }: RenderOptions
): string {
  const groups = groupCommits(commits.map(parseCommit));
  const lines: string[] = [
    `# Release ${date}${version ? ` (v${version})` : ''}`,
    '',
    since
      ? `Commits após \`${since}\` até \`${until}\` (${commits.length}).`
      : `Todos os commits até \`${until}\` (${commits.length}).`,
    'Gerado automaticamente a partir das mensagens de commit.',
  ];
  for (const id of SECTION_ORDER) {
    if (groups[id].length === 0) continue;
    lines.push('', `## ${SECTION_TITLES[id]}`, '');
    lines.push(...groups[id].map(renderLine));
  }
  if (commits.length === 0)
    lines.push('', 'Nenhuma mudança desde a última release.');
  return `${lines.join('\n')}\n`;
}

export interface ParsedRelease {
  title: string;
  /** From "(v0.1)" in the title, or null. */
  version: string | null;
  summary: string;
  sections: { title: string; items: string[] }[];
}

/** Reads back a file written by renderNotes (used by the admin page). */
export function parseReleaseNotes(markdown: string): ParsedRelease {
  const release: ParsedRelease = {
    title: '',
    version: null,
    summary: '',
    sections: [],
  };
  const summary: string[] = [];
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## ')) {
      release.sections.push({ title: line.slice(3), items: [] });
    } else if (line.startsWith('# ')) {
      release.title = line.slice(2);
      release.version = /\(v([\w.]+)\)\s*$/.exec(release.title)?.[1] ?? null;
    } else if (line.startsWith('- ')) {
      release.sections.at(-1)?.items.push(line.slice(2));
    } else if (release.sections.length === 0) {
      summary.push(line);
    }
  }
  release.summary = summary.join(' ');
  return release;
}

/** Version of the newest release that has one (releases come newest first). */
export function latestVersion(
  releases: { version: string | null }[]
): string | null {
  return releases.find((r) => r.version)?.version ?? null;
}
