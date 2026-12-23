/**
 * @jest-environment node
 */
import fs from 'node:fs';
import path from 'node:path';

// Source-level guards for two mistakes that already reached production:
// - `validateInput: true` stripped quotes, hyphens and "script" from what
//   users saved; routes validate with Zod instead (.kiro/rules.md, Security).
// - JSON.stringify inside <script type="application/ld+json"> lets a
//   "</script>" in data end the tag (XSS); use safeJsonLd.

const ROOT = path.resolve(__dirname, '../../..');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = ['app', 'components', 'lib'].flatMap((d) =>
  sourceFiles(path.join(ROOT, d))
);
const rel = (f: string) => path.relative(ROOT, f);

describe('source guards', () => {
  it('no API route strips input with validateInput: true', () => {
    const offenders = files.filter((f) =>
      /validateInput:\s*true/.test(fs.readFileSync(f, 'utf8'))
    );
    expect(offenders.map(rel)).toEqual([]);
  });

  it('JSON-LD is never serialized with plain JSON.stringify', () => {
    const offenders = files.filter((f) =>
      /dangerouslySetInnerHTML=\{\{\s*__html:\s*JSON\.stringify\(/.test(
        fs.readFileSync(f, 'utf8')
      )
    );
    expect(offenders.map(rel)).toEqual([]);
  });

  it('the @prisma/client test mock has the same enum values as schema.prisma', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mock = require(path.join(ROOT, '__mocks__/@prisma/client.ts'));
    const schema = fs.readFileSync(
      path.join(ROOT, 'prisma/schema.prisma'),
      'utf8'
    );
    for (const name of ['ActivityType', 'ResourceType', 'ConsentType']) {
      const block = schema.match(new RegExp(`enum ${name} \\{([^}]*)\\}`));
      expect(block).not.toBeNull();
      const values = block![1]
        .split('\n')
        .map((l) => l.replace(/\/\/.*$/, '').trim())
        .filter(Boolean);
      expect(Object.keys(mock[name]).sort()).toEqual(values.sort());
    }
  });
});
