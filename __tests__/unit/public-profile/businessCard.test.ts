/**
 * @jest-environment node
 */
import {
  buildBusinessCardPdf,
  CARD,
  displayUrl,
  GRID,
  WHATSAPP_PATH,
} from '@/lib/public-profile/businessCard';
import { PDFDict, PDFDocument, PDFName, PDFPage } from 'pdf-lib';
import sharp from 'sharp';

const base = {
  displayName: 'Ana Luíza Souza',
  crfa: '3-11387',
  whatsapp: '48991927516',
  username: 'ana.souza',
  cityLabel: 'Florianópolis/SC',
  specialties: ['Linguagem', 'Fala', 'Motricidade orofacial'],
  profileUrl: 'https://uat.almanaquedafala.com.br/@ana.souza',
};

const MM = 72 / 25.4;

describe('buildBusinessCardPdf', () => {
  it('should build two A4 pages: fronts and backs', async () => {
    const doc = await PDFDocument.load(await buildBusinessCardPdf(base));
    expect(doc.getPageCount()).toBe(2);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      expect(Math.round(width)).toBe(595);
      expect(Math.round(height)).toBe(842);
    }
    expect(doc.getTitle()).toBe('Cartão de visita - Ana Luíza Souza');
  });

  it('should draw dashed cutting lines along every card edge, on the fronts only', async () => {
    const spy = jest.spyOn(PDFPage.prototype, 'drawLine');
    try {
      await buildBusinessCardPdf(base);
      const dashed = spy.mock.contexts
        .map((page, i) => ({ page, opts: spy.mock.calls[i][0] }))
        .filter(({ opts }) => opts.dashArray?.length);
      // (cols + 1) vertical + (rows + 1) horizontal lines.
      expect(dashed).toHaveLength(GRID.cols + 1 + GRID.rows + 1);
      expect(new Set(dashed.map((d) => d.page)).size).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('should lay out 10 cards of 9 x 5 cm that fit on A4 with room for cut marks', () => {
    expect(CARD.width / MM).toBeCloseTo(90, 5);
    expect(CARD.height / MM).toBeCloseTo(50, 5);
    expect(GRID.cols * GRID.rows).toBe(10);
    // At least 10 mm of margin on every side for the cut marks.
    expect((595.28 - CARD.width * GRID.cols) / 2).toBeGreaterThan(10 * MM);
    expect((841.89 - CARD.height * GRID.rows) / 2).toBeGreaterThan(10 * MM);
  });

  it('should put the images on the backs only: QR code and logo, plus the photo when there is one', async () => {
    const refs = async (photo?: Uint8Array) => {
      const doc = await PDFDocument.load(
        await buildBusinessCardPdf({ ...base, photo })
      );
      return [0, 1].map((index) => {
        const xobjects = doc
          .getPage(index)
          .node.Resources()
          ?.lookupMaybe(PDFName.of('XObject'), PDFDict);
        return xobjects ? xobjects.values().map((v) => v.toString()) : [];
      });
    };
    const [front, back] = await refs();
    expect(front).toEqual([]); // the WhatsApp glyph is a vector path
    expect(back).toHaveLength(20); // QR + logo on each of the 10 cards
    expect(new Set(back).size).toBe(2); // each embedded once

    const photo = await sharp({
      create: { width: 64, height: 64, channels: 3, background: '#888888' },
    })
      .webp()
      .toBuffer();
    const [, withPhoto] = await refs(photo);
    expect(withPhoto).toHaveLength(30);
    expect(new Set(withPhoto).size).toBe(3);
  });

  it('should fall back to the initial when the photo cannot be read', async () => {
    const bytes = await buildBusinessCardPdf({
      ...base,
      photo: new Uint8Array([1, 2, 3]),
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });

  it('should spell out the arc flags of the WhatsApp glyph (pdf-lib writes NaN for "0 01")', () => {
    // Regression: the compact form from the SVG icon ("a9.87 9.87 0 01-5.03")
    // drew a broken icon and made PDF readers report syntax errors.
    expect(WHATSAPP_PATH).not.toMatch(/\s0\s0[01][-\d.]/);
    expect(WHATSAPP_PATH.match(/[aA]/g)).toHaveLength(6);
  });

  it('should not fail on long names or characters the PDF font cannot encode', async () => {
    const bytes = await buildBusinessCardPdf({
      ...base,
      displayName: 'Dra. Maria Aparecida “Cida” Fernandes de Albuquerque — 😊',
      cityLabel: 'São José do Vale do Rio Preto/RJ',
      specialties: [],
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });

  it('should show a short, readable profile address', () => {
    expect(displayUrl('https://www.almanaquedafala.com.br/@ana.souza')).toBe(
      'almanaquedafala.com.br/@ana.souza'
    );
    expect(displayUrl('https://uat.almanaquedafala.com.br/@ana/')).toBe(
      'uat.almanaquedafala.com.br/@ana'
    );
  });
});
