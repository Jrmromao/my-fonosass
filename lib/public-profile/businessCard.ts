import 'server-only';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import QRCode from 'qrcode';
import { encodable, wrap } from './familyPage';
import { formatWhatsapp } from './whatsapp';

/**
 * Business card ("cartão de visita") of a public profile, print-ready: A4
 * sheets with 10 cards of 9 x 5 cm (Brazilian standard) and cut marks.
 * Page 1 has the fronts, page 2 the backs with the columns swapped, so a
 * double-sided print (long-edge flip) puts each back behind its front.
 * Text only (prints well on any paper); the QR code opens /@usuario.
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
}

const MM = 72 / 25.4;
const A4 = { width: 595.28, height: 841.89 };
export const CARD = { width: 90 * MM, height: 50 * MM };
export const GRID = { cols: 2, rows: 5 };
const PAD = 5 * MM;
const MARK = 4 * MM;
const MARK_GAP = 1.5 * MM;

const NAVY = rgb(0.09, 0.1, 0.2);
const MUTED = rgb(0.32, 0.33, 0.4);
const CORAL = rgb(0.75, 0.28, 0.22);
const LIGHT = rgb(0.75, 0.76, 0.8);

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
  const nameSize = fitSize(bold, name, 13, 9, inner);
  const nameLines = wrap(bold, name, nameSize, inner).slice(0, 2);
  const role = encodable(regular, `Fonoaudiologia · CRFa ${input.crfa}`);
  const areas = encodable(regular, input.specialties.slice(0, 3).join(' · '));
  const areasLines = areas ? wrap(regular, areas, 7.5, inner).slice(0, 2) : [];
  const whatsapp = encodable(
    bold,
    `WhatsApp ${formatWhatsapp(input.whatsapp)}`
  );
  const handle = encodable(regular, `@${input.username}`);
  const city = encodable(regular, input.cityLabel);
  const link = encodable(regular, displayUrl(input.profileUrl));
  const withCity = `${handle}  ·  ${city}`;
  // Long city names drop to the @ only rather than overflowing the card.
  const footer =
    regular.widthOfTextAtSize(withCity, 7.5) <= inner ? withCity : handle;

  const qrPng = await QRCode.toBuffer(input.profileUrl, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 0,
    width: 600,
  });
  const qr = await doc.embedPng(qrPng);

  // ---------------------------------------------------------------- fronts
  const front = doc.addPage([A4.width, A4.height]);
  drawCutMarks(front);
  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      const { x, y } = cardAt(col, row);
      const left = x + PAD;
      let cursor = y + CARD.height - PAD - nameSize;
      for (const line of nameLines) {
        front.drawText(line, {
          x: left,
          y: cursor,
          size: nameSize,
          font: bold,
          color: NAVY,
        });
        cursor -= nameSize * 1.15;
      }
      cursor -= 1;
      front.drawText(role, {
        x: left,
        y: cursor,
        size: 8,
        font: regular,
        color: MUTED,
      });
      cursor -= 10;
      for (const line of areasLines) {
        front.drawText(line, {
          x: left,
          y: cursor,
          size: 7.5,
          font: regular,
          color: MUTED,
        });
        cursor -= 9;
      }
      front.drawRectangle({
        x: left,
        y: y + PAD + 30,
        width: 18,
        height: 1.6,
        color: CORAL,
      });
      front.drawText(whatsapp, {
        x: left,
        y: y + PAD + 17,
        size: 9.5,
        font: bold,
        color: NAVY,
      });
      front.drawText(footer, {
        x: left,
        y: y + PAD + 5,
        size: 7.5,
        font: regular,
        color: MUTED,
      });
    }
  }

  // ----------------------------------------------------------------- backs
  const back = doc.addPage([A4.width, A4.height]);
  drawCutMarks(back);
  const qrSize = CARD.height - PAD * 2;
  const textX = PAD + qrSize + 4 * MM;
  const textWidth = CARD.width - textX - PAD;
  const hint = wrap(
    regular,
    encodable(
      regular,
      'Aponte a câmera do celular para ver o perfil e falar pelo WhatsApp.'
    ),
    7.5,
    textWidth
  );
  const linkSize = fitSize(regular, link, 7.5, 5.5, textWidth);
  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      // Mirrored column: with a long-edge flip the back of (0,r) lands on (1,r).
      const { x, y } = cardAt(GRID.cols - 1 - col, row);
      back.drawImage(qr, {
        x: x + PAD,
        y: y + PAD,
        width: qrSize,
        height: qrSize,
      });
      let cursor = y + CARD.height - PAD - 9;
      back.drawText(handle, {
        x: x + textX,
        y: cursor,
        size: 9,
        font: bold,
        color: NAVY,
      });
      cursor -= 13;
      for (const line of hint) {
        back.drawText(line, {
          x: x + textX,
          y: cursor,
          size: 7.5,
          font: regular,
          color: MUTED,
        });
        cursor -= 9.5;
      }
      back.drawText(link, {
        x: x + textX,
        y: y + PAD + 12,
        size: linkSize,
        font: regular,
        color: NAVY,
      });
      back.drawText(encodable(regular, 'Perfil no Almanaque da Fala'), {
        x: x + textX,
        y: y + PAD + 2,
        size: 6,
        font: regular,
        color: MUTED,
      });
    }
  }

  return doc.save();
}
