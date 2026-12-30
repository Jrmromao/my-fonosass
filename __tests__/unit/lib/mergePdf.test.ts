/**
 * @jest-environment node
 */
// An activity with several pages downloads as one PDF.
import { mergeIntoPdf } from '@/lib/files/mergePdf';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';

const picture = (width: number, height: number, format: 'jpeg' | 'png') =>
  sharp({ create: { width, height, channels: 3, background: '#fff' } })
    [format]()
    .toBuffer();

it('should put photos and PDFs together, in order, on A4', async () => {
  const sheet = await PDFDocument.create();
  sheet.addPage([200, 300]);
  sheet.addPage([200, 300]);

  const merged = await PDFDocument.load(
    await mergeIntoPdf([
      { bytes: await picture(300, 400, 'jpeg'), fileType: 'image/jpeg' },
      { bytes: await sheet.save(), fileType: 'application/pdf' },
      { bytes: await picture(400, 300, 'png'), fileType: 'image/png' },
    ])
  );

  expect(
    merged.getPages().map((p) => {
      const { width, height } = p.getSize();
      return [Math.round(width), Math.round(height)];
    })
  ).toEqual([
    [595, 842],
    [200, 300],
    [200, 300],
    [842, 595],
  ]);
});
