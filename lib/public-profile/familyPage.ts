import 'server-only';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import QRCode from 'qrcode';
import { FAMILY_PAGE_GUIDANCE } from './options';
import { formatWhatsapp } from './whatsapp';

/**
 * "Para a família" sheet (R10, design D8): one A4 page with the
 * professional's details and a QR code to her public profile, for families.
 * A separate PDF: the activity pages are never opened or changed.
 */
export interface FamilyPageInput {
  displayName: string;
  crfa: string;
  whatsapp: string;
  cityLabel: string;
  /** Absolute URL of the public profile; no QR code when null. */
  profileUrl: string | null;
}

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const NAVY = rgb(0.09, 0.1, 0.2);
const MUTED = rgb(0.32, 0.33, 0.4);
const CORAL = rgb(0.75, 0.28, 0.22);

/**
 * Standard PDF fonts only encode WinAnsi (Portuguese accents are fine).
 * Anything else (e.g. emoji, other scripts) would make pdf-lib throw, so it
 * is replaced instead of failing the download.
 */
export function encodable(font: PDFFont, text: string): string {
  const supported = new Set(font.getCharacterSet());
  const typographic: Record<string, string> = {
    '\u2018': "'",
    '\u2019': "'",
    '\u201c': '"',
    '\u201d': '"',
    '\u2013': '-',
    '\u2014': '-',
    '\u2026': '...',
  };
  return Array.from(text.normalize('NFC'))
    .map((ch) => {
      if (supported.has(ch.codePointAt(0)!)) return ch;
      return typographic[ch] ?? '';
    })
    .join('');
}

export function wrap(
  font: PDFFont,
  text: string,
  size: number,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildFamilyPagePdf(
  input: FamilyPageInput
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Para a família');
  doc.setProducer('Almanaque da Fala');
  doc.setCreator('Almanaque da Fala');

  const page = doc.addPage([A4.width, A4.height]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const width = A4.width - MARGIN * 2;
  let y = A4.height - MARGIN - 10;

  const text = (value: string, font: PDFFont, size: number, color = NAVY) => {
    for (const line of wrap(font, encodable(font, value), size, width)) {
      page.drawText(line, { x: MARGIN, y, size, font, color });
      y -= size * 1.45;
    }
  };

  text('Para a família', bold, 28);
  y -= 6;
  page.drawRectangle({ x: MARGIN, y, width: 64, height: 3, color: CORAL });
  y -= 30;

  text(FAMILY_PAGE_GUIDANCE, regular, 14, MUTED);
  y -= 8;
  text(
    'Em caso de dúvida, entre em contato pelo WhatsApp.',
    regular,
    14,
    MUTED
  );
  y -= 36;

  text(input.displayName, bold, 20);
  text(`Fonoaudiologia · CRFa ${input.crfa}`, regular, 13, MUTED);
  text(input.cityLabel, regular, 13, MUTED);
  y -= 6;
  text(`WhatsApp: ${formatWhatsapp(input.whatsapp)}`, bold, 15);

  if (input.profileUrl) {
    const size = 150;
    const png = await QRCode.toBuffer(input.profileUrl, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 600,
    });
    const image = await doc.embedPng(png);
    y -= 24;
    page.drawImage(image, {
      x: MARGIN,
      y: y - size,
      width: size,
      height: size,
    });
    const labelX = MARGIN + size + 20;
    const labelWidth = width - size - 20;
    let labelY = y - 40;
    for (const line of wrap(
      regular,
      encodable(
        regular,
        'Aponte a câmera do celular para ver o perfil da profissional.'
      ),
      12,
      labelWidth
    )) {
      page.drawText(line, {
        x: labelX,
        y: labelY,
        size: 12,
        font: regular,
        color: MUTED,
      });
      labelY -= 17;
    }
    y -= size;
  }

  page.drawText(
    encodable(regular, 'Perfil no Almanaque da Fala · almanaquedafala.com.br'),
    {
      x: MARGIN,
      y: MARGIN - 10,
      size: 9,
      font: regular,
      color: MUTED,
    }
  );

  return doc.save();
}
