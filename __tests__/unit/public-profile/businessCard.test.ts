/**
 * @jest-environment node
 */
import {
  buildBusinessCardPdf,
  CARD,
  displayUrl,
  GRID,
} from '@/lib/public-profile/businessCard';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';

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

  it('should lay out 10 cards of 9 x 5 cm that fit on A4 with room for cut marks', () => {
    expect(CARD.width / MM).toBeCloseTo(90, 5);
    expect(CARD.height / MM).toBeCloseTo(50, 5);
    expect(GRID.cols * GRID.rows).toBe(10);
    // At least 10 mm of margin on every side for the cut marks.
    expect((595.28 - CARD.width * GRID.cols) / 2).toBeGreaterThan(10 * MM);
    expect((841.89 - CARD.height * GRID.rows) / 2).toBeGreaterThan(10 * MM);
  });

  it('should put the QR code on the backs only, embedded once', async () => {
    const doc = await PDFDocument.load(await buildBusinessCardPdf(base));
    const imageRefs = (index: number) => {
      const xobjects = doc
        .getPage(index)
        .node.Resources()
        ?.lookupMaybe(PDFName.of('XObject'), PDFDict);
      return xobjects ? xobjects.values().map((v) => v.toString()) : [];
    };
    expect(imageRefs(0)).toEqual([]);
    const back = imageRefs(1);
    expect(back).toHaveLength(10); // one per card
    expect(new Set(back).size).toBe(1); // the same embedded image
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
