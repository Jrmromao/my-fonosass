/**
 * Regression (2026-12): printed activity PDFs said "Exercício gerado por IA".
 * How activities are made is internal (.agents/rules.md, "AI Usage"): no page,
 * e-mail or PDF may say it. Scans the source that produces public text;
 * comments, prompts and the editorial blog are out of scope.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['app', 'components', 'lib', 'services'];
const CLAIM =
  /(gerad|cri|feit|produzid|elaborad)[oa]s? (por|com) (IA\b|AI\b|intelig[eê]ncia artificial)|\bcom IA\b|AI[- ](generated|powered)/i;

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(full);
    return /\.(ts|tsx|html|json)$/.test(entry.name) ? [full] : [];
  });
}

const isComment = (line: string) => /^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line);

describe('public text never says activities are made with AI', () => {
  it('should find no such claim in pages, e-mails or PDF renderers', () => {
    const found = ROOTS.flatMap((root) =>
      sources(path.join(process.cwd(), root)).flatMap((file) =>
        fs
          .readFileSync(file, 'utf8')
          .split('\n')
          .filter((line) => !isComment(line) && CLAIM.test(line))
          .map(
            (line) => `${path.relative(process.cwd(), file)}: ${line.trim()}`
          )
      )
    );
    expect(found).toEqual([]);
  });
});
