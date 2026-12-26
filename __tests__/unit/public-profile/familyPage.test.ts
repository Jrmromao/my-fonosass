/**
 * @jest-environment node
 */
import { buildFamilyPagePdf } from '@/lib/public-profile/familyPage';
import { PDFDocument } from 'pdf-lib';

const base = {
  displayName: 'Ana Luíza Souza',
  crfa: '3-11387',
  whatsapp: '48991927516',
  cityLabel: 'Florianópolis/SC',
};

describe('buildFamilyPagePdf', () => {
  it('should build a one-page A4 PDF', async () => {
    const bytes = await buildFamilyPagePdf({
      ...base,
      profileUrl: 'https://www.almanaquedafala.com.br/fono/ana-luiza-souza',
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
    expect(doc.getTitle()).toBe('Para a família');
  });

  it('should embed the QR code only when there is a profile URL', async () => {
    const withQr = await buildFamilyPagePdf({
      ...base,
      profileUrl: 'https://example.com/fono/x',
    });
    const withoutQr = await buildFamilyPagePdf({ ...base, profileUrl: null });
    expect(withQr.length).toBeGreaterThan(withoutQr.length + 500);
  });

  it('should not fail on characters the PDF font cannot encode', async () => {
    const bytes = await buildFamilyPagePdf({
      ...base,
      displayName: 'Ana “Fono” Souza — 😊 Łukasz',
      profileUrl: null,
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
