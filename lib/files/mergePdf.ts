import 'server-only';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';

// An activity with several pages downloads as one PDF, ready to print. The
// stored files are not changed.

const A4 = { short: 595.28, long: 841.89 };

export async function mergeIntoPdf(
  files: { bytes: Uint8Array; fileType: string }[]
): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const { bytes, fileType } of files) {
    if (fileType === 'application/pdf') {
      const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pages = await merged.copyPages(source, source.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
      continue;
    }
    const image =
      fileType === 'image/jpeg'
        ? await merged.embedJpg(bytes)
        : await merged.embedPng(
            fileType === 'image/png'
              ? bytes
              : await sharp(bytes).png().toBuffer()
          );
    // An A4 sheet, turned to match the picture, which fills it without cropping.
    const wide = image.width > image.height;
    const size: [number, number] = wide
      ? [A4.long, A4.short]
      : [A4.short, A4.long];
    const scale = Math.min(size[0] / image.width, size[1] / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    merged.addPage(size).drawImage(image, {
      x: (size[0] - width) / 2,
      y: (size[1] - height) / 2,
      width,
      height,
    });
  }
  return merged.save();
}
