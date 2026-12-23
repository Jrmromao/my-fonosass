import { describe, expect, it } from '@jest/globals';
import {
  contentDisposition,
  downloadBaseName,
  extensionFor,
  fileNameFromDisposition,
  pageFileName,
} from '@/lib/files/filename';

describe('downloadBaseName', () => {
  it('uses brand, phoneme and activity name', () => {
    expect(
      downloadBaseName({ name: 'Peixe', phoneme: 'B', type: 'SPEECH' })
    ).toBe('Almanaque da Fala - Fonema B - Peixe');
  });

  it('names special phonemes', () => {
    expect(
      downloadBaseName({ name: 'Rato', phoneme: 'R_FORTE', type: 'SPEECH' })
    ).toBe('Almanaque da Fala - Fonema R forte - Rato');
    expect(
      downloadBaseName({ name: 'Mas', phoneme: 'ARQ_S', type: 'SPEECH' })
    ).toBe('Almanaque da Fala - Arquifonema S - Mas');
  });

  it('uses the category when there is no phoneme', () => {
    expect(
      downloadBaseName({ name: 'Cores', phoneme: '', type: 'COLOURS' })
    ).toBe('Almanaque da Fala - Cores - Cores');
  });

  it('removes characters that are invalid in file names', () => {
    const name = downloadBaseName({
      name: 'A/B: "teste"?*',
      phoneme: 'B',
      type: 'SPEECH',
    });
    expect(name).not.toMatch(/[\\/:*?"<>|]/);
    expect(name).toBe('Almanaque da Fala - Fonema B - A B teste');
  });

  it('keeps accents and limits the length', () => {
    expect(
      downloadBaseName({ name: 'Pão de açúcar', phoneme: 'P', type: 'SPEECH' })
    ).toContain('Pão de açúcar');
    const long = downloadBaseName({
      name: 'x'.repeat(300),
      phoneme: 'P',
      type: 'SPEECH',
    });
    expect(long.length).toBeLessThanOrEqual(120);
  });

  it('falls back when the name is empty', () => {
    expect(
      downloadBaseName({ name: '  /  ', phoneme: 'B', type: 'SPEECH' })
    ).toBe('Almanaque da Fala - Fonema B - Atividade');
  });
});

describe('pageFileName', () => {
  it('has no suffix for a single-page activity', () => {
    expect(pageFileName('X', 'pdf', { number: 1, total: 1 })).toBe('X.pdf');
  });

  it('adds "página n de total" for several pages', () => {
    expect(pageFileName('X', 'png', { number: 2, total: 4 })).toBe(
      'X (página 2 de 4).png'
    );
  });
});

describe('extensionFor', () => {
  it('maps MIME types', () => {
    expect(extensionFor('application/pdf')).toBe('pdf');
    expect(extensionFor('image/png')).toBe('png');
    expect(extensionFor('image/jpeg')).toBe('jpg');
    expect(extensionFor('image/webp')).toBe('webp');
    expect(extensionFor('application/octet-stream')).toBe('pdf');
  });
});

describe('contentDisposition', () => {
  it('sends an ASCII fallback and the UTF-8 name', () => {
    const header = contentDisposition('Almanaque - página 2 (ação).pdf');
    expect(header).toContain('attachment;');
    expect(header).toContain('filename="Almanaque - pagina 2 (acao).pdf"');
    expect(header).toContain("filename*=UTF-8''Almanaque%20-%20p%C3%A1gina");
    // Never percent-encode inside the plain filename (the old %20 bug).
    expect(header.match(/filename="([^"]+)"/)?.[1]).not.toContain('%');
  });

  it('cannot be broken out of by quotes in the name', () => {
    const header = contentDisposition('a"b\\c.pdf');
    expect(header.match(/filename="([^"]+)"/)?.[1]).toBe('a_b_c.pdf');
  });

  it('round-trips through fileNameFromDisposition', () => {
    const name = 'Almanaque da Fala - Fonema B - Pão (página 2 de 4).pdf';
    expect(fileNameFromDisposition(contentDisposition(name))).toBe(name);
  });

  it('reads a plain filename and tolerates missing headers', () => {
    expect(fileNameFromDisposition('attachment; filename="a.pdf"')).toBe(
      'a.pdf'
    );
    expect(fileNameFromDisposition(null)).toBeNull();
  });
});
