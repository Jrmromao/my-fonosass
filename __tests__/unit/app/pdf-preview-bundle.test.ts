/**
 * @jest-environment node
 */
// Regression: on Vercel every PDF preview answered 500, "Cannot find module
// pdf.worker.mjs". Files loaded at runtime are not traced into the function
// unless next.config.js includes them.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const config = require('../../../next.config.js');

/** Every API route that renders previews (imports getPreview). */
function previewRoutes(dir = 'app/api'): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return previewRoutes(path);
    return name === 'route.ts' &&
      /\bgetPreview\b/.test(readFileSync(path, 'utf8'))
      ? [path.replace(/^app/, '').replace(/\/route\.ts$/, '')]
      : [];
  });
}

const routes = previewRoutes();

it('should find the preview routes', () => {
  expect(routes).toEqual(
    expect.arrayContaining([
      '/api/activities/[id]/preview',
      '/api/public-preview/[id]',
    ])
  );
});

it.each(routes)('should ship the pdf.js files with %s', (route) => {
  const key = route.replace(/\[[^\]]+\]/g, '*');
  expect(config.outputFileTracingIncludes[key]).toEqual(
    expect.arrayContaining([
      './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
      './node_modules/pdfjs-dist/standard_fonts/**',
    ])
  );
});
