import 'server-only';
import { EMAIL_LOGO_BASE64 } from '@/services/emailLogo';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { encodable, wrap } from './familyPage';
import { formatWhatsapp } from './whatsapp';

/**
 * Business card ("cartão de visita") of a public profile, print-ready: A4
 * sheets with 10 cards of 9 x 5 cm (Brazilian standard) and cut marks.
 *
 * Front: coral rules at the top and bottom, the name large, the role, and
 * two icon rows (WhatsApp and the profile link). Back: round photo (or the
 * initial), name and role on the left, a large QR code to /@usuario on the
 * right, the Almanaque da Fala logo in the corner.
 *
 * Page 1 has the fronts, page 2 the backs with the columns swapped, so a
 * double-sided print (long-edge flip) puts each back behind its front.
 */
export interface BusinessCardInput {
  displayName: string;
  crfa: string;
  whatsapp: string;
  username: string;
  cityLabel: string;
  /** Up to 3 labels, already in pt-BR. */
  specialties: string[];
  /** Absolute URL of the live public profile. */
  profileUrl: string;
  /** Profile photo bytes (any format sharp reads); initial when absent. */
  photo?: Uint8Array | null;
}

const MM = 72 / 25.4;
const A4 = { width: 595.28, height: 841.89 };
export const CARD = { width: 90 * MM, height: 50 * MM };
export const GRID = { cols: 2, rows: 5 };
const PAD = 5.5 * MM;
const MARK = 4 * MM;
const MARK_GAP = 1.5 * MM;

const NAVY = rgb(0.09, 0.1, 0.2);
const MUTED = rgb(0.36, 0.37, 0.44);
const CORAL = rgb(0.75, 0.28, 0.22);
const WHATSAPP = rgb(0.027, 0.369, 0.329); // whatsapp-700 #075E54
const VIOLET_100 = rgb(0.93, 0.91, 0.99);
const VIOLET_950 = rgb(0.18, 0.06, 0.4);
const LIGHT = rgb(0.75, 0.76, 0.8);
const WHITE = rgb(1, 1, 1);

/**
 * WhatsApp glyph (24x24 viewBox), same as components/public-profile/WhatsAppIcon,
 * with the arc flags spelled out ("0 0 1"): pdf-lib does not parse the
 * compact form ("0 01") and writes NaN into the PDF.
 */
export const WHATSAPP_PATH =
  'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1 -5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1 -1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0 -3.48-8.413z';

const ORIGIN = {
  x: (A4.width - CARD.width * GRID.cols) / 2,
  y: (A4.height - CARD.height * GRID.rows) / 2,
};

/** Bottom-left corner of the card at (col, row); row 0 is the top. */
function cardAt(col: number, row: number) {
  return {
    x: ORIGIN.x + col * CARD.width,
    y: ORIGIN.y + (GRID.rows - 1 - row) * CARD.height,
  };
}

/** Cut marks on the outer margins, in line with every card edge. */
function drawCutMarks(page: PDFPage) {
  const right = ORIGIN.x + CARD.width * GRID.cols;
  const top = ORIGIN.y + CARD.height * GRID.rows;
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: 0.4,
      color: LIGHT,
    });
  for (let c = 0; c <= GRID.cols; c += 1) {
    const x = ORIGIN.x + c * CARD.width;
    line(x, top + MARK_GAP, x, top + MARK_GAP + MARK);
    line(x, ORIGIN.y - MARK_GAP, x, ORIGIN.y - MARK_GAP - MARK);
  }
  for (let r = 0; r <= GRID.rows; r += 1) {
    const y = ORIGIN.y + r * CARD.height;
    line(ORIGIN.x - MARK_GAP, y, ORIGIN.x - MARK_GAP - MARK, y);
    line(right + MARK_GAP, y, right + MARK_GAP + MARK, y);
  }
}

/** Dashed cutting guides along every card edge (fronts only, so a slightly
 * misaligned double-sided print does not show stray lines on the backs). */
function drawCutGuides(page: PDFPage) {
  const right = ORIGIN.x + CARD.width * GRID.cols;
  const top = ORIGIN.y + CARD.height * GRID.rows;
  const dashed = (x1: number, y1: number, x2: number, y2: number) =>
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: 0.5,
      color: LIGHT,
      dashArray: [3, 2.5],
    });
  for (let c = 0; c <= GRID.cols; c += 1) {
    const x = ORIGIN.x + c * CARD.width;
    dashed(x, ORIGIN.y, x, top);
  }
  for (let r = 0; r <= GRID.rows; r += 1) {
    const y = ORIGIN.y + r * CARD.height;
    dashed(ORIGIN.x, y, right, y);
  }
}

/** Largest size (down to `min`) at which `text` fits in `maxWidth`. */
function fitSize(
  font: PDFFont,
  text: string,
  size: number,
  min: number,
  maxWidth: number
) {
  let s = size;
  while (s > min && font.widthOfTextAtSize(text, s) > maxWidth) s -= 0.5;
  return s;
}

/** "https://www.almanaquedafala.com.br/@ana" -> "almanaquedafala.com.br/@ana". */
export function displayUrl(url: string): string {
  return url
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

/** Square photo cropped to a circle (transparent corners), as PNG. */
export async function roundPhotoPng(bytes: Uint8Array): Promise<Buffer> {
  const size = 360;
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
  );
  return sharp(bytes, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(size, size, { fit: 'cover', position: 'attention' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/** Small rounded square with a glyph, used before each contact row. */
function drawIconBox(
  page: PDFPage,
  x: number,
  y: number,
  size: number,
  color: ReturnType<typeof rgb>,
  draw: (cx: number, cy: number) => void
) {
  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    color,
    borderColor: color,
    borderWidth: 0,
  });
  draw(x + size / 2, y + size / 2);
}

export async function buildBusinessCardPdf(
  input: BusinessCardInput
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Cartão de visita - ${input.displayName}`);
  doc.setProducer('Almanaque da Fala');
  doc.setCreator('Almanaque da Fala');
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const inner = CARD.width - PAD * 2;

  const name = encodable(bold, input.displayName.trim());
  const role = encodable(regular, `Fonoaudiologia · CRFa ${input.crfa}`);
  const areas = encodable(regular, input.specialties.slice(0, 3).join(' · '));
  const phone = encodable(bold, formatWhatsapp(input.whatsapp));
  const link = encodable(regular, displayUrl(input.profileUrl));
  const city = encodable(regular, input.cityLabel);
  const handle = encodable(bold, `@${input.username}`);

  const qr = await doc.embedPng(
    await QRCode.toBuffer(input.profileUrl, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 0,
      width: 600,
    })
  );
  const logo = await doc.embedPng(Buffer.from(EMAIL_LOGO_BASE64, 'base64'));
  let photo: PDFImage | null = null;
  if (input.photo?.length) {
    try {
      photo = await doc.embedPng(await roundPhotoPng(input.photo));
    } catch {
      photo = null; // unreadable photo: the initial is used
    }
  }

  // ---------------------------------------------------------------- fronts
  const front = doc.addPage([A4.width, A4.height]);
  drawCutMarks(front);
  drawCutGuides(front);
  const nameSize = fitSize(bold, name, 15, 10, inner);
  const nameLines = wrap(bold, name, nameSize, inner).slice(0, 2);
  const icon = 4.2 * MM;
  const linkText = fitSize(regular, link, 8, 6, inner - icon - 2.5 * MM);

  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      const { x, y } = cardAt(col, row);
      const left = x + PAD;
      const rule = { x: left, width: inner, height: 1.1 };
      front.drawRectangle({
        ...rule,
        y: y + CARD.height - 4 * MM,
        color: CORAL,
      });
      front.drawRectangle({ ...rule, y: y + 4 * MM - 1.1, color: CORAL });

      let cursor = y + CARD.height - 4 * MM - 3.2 * MM - nameSize;
      for (const line of nameLines) {
        front.drawText(line, {
          x: left,
          y: cursor,
          size: nameSize,
          font: bold,
          color: NAVY,
        });
        cursor -= nameSize * 1.12;
      }
      cursor -= 0.5;
      front.drawText(role, {
        x: left,
        y: cursor,
        size: 8.5,
        font: regular,
        color: MUTED,
      });
      if (areas && nameLines.length === 1) {
        cursor -= 10;
        const areaLine = wrap(regular, areas, 7.5, inner)[0] ?? '';
        front.drawText(areaLine, {
          x: left,
          y: cursor,
          size: 7.5,
          font: regular,
          color: MUTED,
        });
      }

      // Contact rows, from the bottom rule up.
      const linkY = y + 4 * MM + 2.6 * MM;
      const phoneY = linkY + icon + 1.6 * MM;
      drawIconBox(front, left, phoneY, icon, WHATSAPP, (cx, cy) => {
        const scale = (icon * 0.68) / 24;
        front.drawSvgPath(WHATSAPP_PATH, {
          x: cx - 12 * scale,
          y: cy + 12 * scale,
          scale,
          color: WHITE,
        });
      });
      front.drawText(phone, {
        x: left + icon + 2.5 * MM,
        y: phoneY + icon / 2 - 3.4,
        size: 9.5,
        font: bold,
        color: NAVY,
      });
      drawIconBox(front, left, linkY, icon, CORAL, (cx, cy) => {
        const at = '@';
        const s = 8.5;
        front.drawText(at, {
          x: cx - bold.widthOfTextAtSize(at, s) / 2,
          y: cy - 3,
          size: s,
          font: bold,
          color: WHITE,
        });
      });
      front.drawText(link, {
        x: left + icon + 2.5 * MM,
        y: linkY + icon / 2 - 2.8,
        size: linkText,
        font: regular,
        color: CORAL,
      });
    }
  }

  // ----------------------------------------------------------------- backs
  const back = doc.addPage([A4.width, A4.height]);
  drawCutMarks(back);
  const qrSize = 33 * MM;
  const avatar = 15 * MM;
  const colWidth = CARD.width - PAD * 2 - qrSize - 4 * MM;
  const backNameSize = fitSize(bold, name, 10.5, 7.5, colWidth);
  const backNameLines = wrap(bold, name, backNameSize, colWidth).slice(0, 2);
  const roleLines = wrap(regular, role, 7, colWidth).slice(0, 2);
  const logoHeight = 7 * MM;
  const logoWidth = (logo.width / logo.height) * logoHeight;
  // "Dra. Maria" -> "M": professional titles are skipped.
  const initial = encodable(
    bold,
    (
      name.replace(/^(dra?|fga|fgo|prof[ae]?)\.?\s+/i, '').charAt(0) || 'A'
    ).toUpperCase()
  );

  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      // Mirrored column: with a long-edge flip the back of (0,r) lands on (1,r).
      const { x, y } = cardAt(GRID.cols - 1 - col, row);
      const qrX = x + CARD.width - PAD - qrSize;
      const qrY = y + (CARD.height - qrSize) / 2;
      back.drawImage(qr, { x: qrX, y: qrY, width: qrSize, height: qrSize });

      const centerX = x + PAD + colWidth / 2;
      const avatarY = y + CARD.height - PAD - avatar;
      if (photo) {
        back.drawImage(photo, {
          x: centerX - avatar / 2,
          y: avatarY,
          width: avatar,
          height: avatar,
        });
      } else {
        back.drawCircle({
          x: centerX,
          y: avatarY + avatar / 2,
          size: avatar / 2,
          color: VIOLET_100,
        });
        const s = 16;
        back.drawText(initial, {
          x: centerX - bold.widthOfTextAtSize(initial, s) / 2,
          y: avatarY + avatar / 2 - s * 0.36,
          size: s,
          font: bold,
          color: VIOLET_950,
        });
      }

      let cursor = avatarY - 2.2 * MM - backNameSize;
      for (const line of backNameLines) {
        back.drawText(line, {
          x: centerX - bold.widthOfTextAtSize(line, backNameSize) / 2,
          y: cursor,
          size: backNameSize,
          font: bold,
          color: NAVY,
        });
        cursor -= backNameSize * 1.15;
      }
      for (const line of roleLines) {
        back.drawText(line, {
          x: centerX - regular.widthOfTextAtSize(line, 7) / 2,
          y: cursor,
          size: 7,
          font: regular,
          color: MUTED,
        });
        cursor -= 8.5;
      }

      back.drawImage(logo, {
        x: x + PAD,
        y: y + PAD - 1.5 * MM,
        width: logoWidth,
        height: logoHeight,
      });
      const tag = handle;
      const tagSize = fitSize(
        bold,
        tag,
        7,
        5.5,
        colWidth - logoWidth - 1.5 * MM
      );
      back.drawText(tag, {
        x: x + PAD + logoWidth + 1.5 * MM,
        y: y + PAD + 1.2,
        size: tagSize,
        font: bold,
        color: CORAL,
      });
      // City under the QR code, small.
      const citySize = fitSize(regular, city, 6, 5, qrSize);
      back.drawText(city, {
        x: qrX + (qrSize - regular.widthOfTextAtSize(city, citySize)) / 2,
        y: qrY - 2.6 * MM,
        size: citySize,
        font: regular,
        color: MUTED,
      });
    }
  }

  return doc.save();
}
