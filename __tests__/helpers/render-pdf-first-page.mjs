// Runs in plain Node (not Jest: pdfjs-dist 6 is ESM-only). Renders page 1 of
// the PDF given as argv[2] the same way lib/files/preview.ts does (same
// pdf.js options, same root @napi-rs/canvas) and prints a JSON summary with
// a few sampled pixels. Keep the pdf.js calls in sync with preview.ts.
import fs from 'node:fs';
import path from 'node:path';

const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const { createCanvas } = await import('@napi-rs/canvas');

const loadingTask = pdfjs.getDocument({
  data: new Uint8Array(fs.readFileSync(process.argv[2])),
  disableFontFace: true,
  useSystemFonts: false,
  standardFontDataUrl:
    path.join(process.cwd(), 'node_modules/pdfjs-dist/standard_fonts') + '/',
  stopAtErrors: false,
});
const doc = await loadingTask.promise;
try {
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: Math.min((480 * 2) / base.width, 4),
  });
  const canvas = createCanvas(
    Math.ceil(viewport.width),
    Math.ceil(viewport.height)
  );
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;

  const at = (xr, yr) => {
    const d = ctx.getImageData(
      Math.floor(canvas.width * xr),
      Math.floor(canvas.height * yr),
      1,
      1
    ).data;
    return [d[0], d[1], d[2]];
  };
  console.log(
    JSON.stringify({
      version: pdfjs.version,
      width: canvas.width,
      height: canvas.height,
      pink: at(0.5, 0.12),
      blue: at(0.25, 0.4),
      white: at(0.97, 0.97),
    })
  );
} finally {
  await loadingTask.destroy();
}
