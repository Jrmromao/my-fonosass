/**
 * @jest-environment node
 */
import { describe, expect, it, jest } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import sharp from 'sharp';

// lib/files/preview.ts renders page 1 of a PDF with pdfjs-dist + @napi-rs/canvas.
// Regression for the pdfjs-dist 6 upgrade, which broke previews two ways:
//  1. pdf.js 6 builds Path2D with its OWN @napi-rs/canvas; a different root
//     version made every vector fill throw ("Value is none of these types
//     String, Path").
//  2. PDFDocumentProxy.destroy() is gone; teardown is loadingTask.destroy().
// pdfjs-dist 6 is ESM-only and Jest runs CJS, so the real render runs in a
// child Node process (__tests__/helpers/render-pdf-first-page.mjs).

jest.setTimeout(60_000);

async function samplePdf(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  // Vector fill (the call that broke) and a stroked line.
  page.drawRectangle({
    x: 40,
    y: 700,
    width: 515,
    height: 80,
    color: rgb(0.92, 0.12, 0.38),
  });
  page.drawLine({
    start: { x: 40, y: 680 },
    end: { x: 555, y: 680 },
    thickness: 3,
    color: rgb(0, 0, 0),
  });
  // Standard font that is NOT embedded: needs pdf.js standard_fonts.
  page.drawText('Exercicios Respiratorios', {
    x: 50,
    y: 640,
    size: 28,
    font,
    color: rgb(0, 0, 0),
  });
  // Raster image inside the PDF.
  const png = await sharp({
    create: { width: 40, height: 40, channels: 3, background: '#2060e0' },
  })
    .png()
    .toBuffer();
  page.drawImage(await pdf.embedPng(png), {
    x: 50,
    y: 400,
    width: 200,
    height: 200,
  });
  return Buffer.from(await pdf.save());
}

describe('PDF preview rendering (pdf.js + canvas)', () => {
  it('should draw vector shapes, text and embedded images (not a blank page)', async () => {
    const file = path.join(
      os.tmpdir(),
      `preview-regression-${process.pid}.pdf`
    );
    fs.writeFileSync(file, await samplePdf());
    let out: string;
    try {
      out = execFileSync(
        process.execPath,
        ['__tests__/helpers/render-pdf-first-page.mjs', file],
        { cwd: process.cwd(), encoding: 'utf8', timeout: 45_000 }
      );
    } finally {
      fs.rmSync(file, { force: true });
    }
    const r = JSON.parse(out.trim().split('\n').pop() as string) as {
      width: number;
      height: number;
      pink: number[];
      blue: number[];
      white: number[];
    };

    expect(r.width).toBe(960);
    expect(r.pink[0]).toBeGreaterThan(200); // filled rectangle
    expect(r.pink[1]).toBeLessThan(80);
    expect(r.blue[2]).toBeGreaterThan(150); // embedded image
    expect(r.blue[0]).toBeLessThan(100);
    expect(r.white).toEqual([255, 255, 255]); // page margin
  });

  it('should have a single @napi-rs/canvas version (pdf.js must share the root one)', () => {
    const root = path.join(process.cwd(), 'node_modules/@napi-rs/canvas');
    const nested = path.join(
      process.cwd(),
      'node_modules/pdfjs-dist/node_modules/@napi-rs/canvas'
    );
    expect(fs.existsSync(root)).toBe(true);
    expect(fs.existsSync(nested)).toBe(false);
  });

  it('should tear pdf.js down through the loading task (document proxy has no destroy())', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'lib/files/preview.ts'),
      'utf8'
    );
    expect(source).toContain('loadingTask.destroy()');
    expect(source).not.toMatch(/\bdoc\.destroy\(\)/);
  });
});
