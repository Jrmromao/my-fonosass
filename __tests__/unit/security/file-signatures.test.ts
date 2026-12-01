import { describe, expect, it } from '@jest/globals';
import {
  matchesFileSignature,
  validateFileContent,
} from '@/lib/security/fileValidation';

// Regression: content validation only looked for executables and scripts, so
// text renamed to .png (or HTML saved as .pdf) passed and only failed later,
// in the watermark step, with a generic "Erro ao processar arquivo".

const bytes = (...b: number[]) => Buffer.from(b);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10);
const PDF = Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj\n');
const GIF = Buffer.from('GIF89a\x01\x00\x01\x00');
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  bytes(0x24, 0, 0, 0),
  Buffer.from('WEBPVP8 '),
]);

describe('matchesFileSignature', () => {
  it('should accept files whose bytes match the declared type', () => {
    expect(matchesFileSignature(PNG, 'image/png')).toBe(true);
    expect(matchesFileSignature(JPEG, 'image/jpeg')).toBe(true);
    expect(matchesFileSignature(PDF, 'application/pdf')).toBe(true);
    expect(matchesFileSignature(GIF, 'image/gif')).toBe(true);
    expect(matchesFileSignature(WEBP, 'image/webp')).toBe(true);
  });

  it('should refuse a file whose bytes are another type', () => {
    expect(matchesFileSignature(JPEG, 'image/png')).toBe(false);
    expect(matchesFileSignature(PNG, 'image/jpeg')).toBe(false);
    expect(matchesFileSignature(PNG, 'application/pdf')).toBe(false);
    expect(matchesFileSignature(PDF, 'image/png')).toBe(false);
    expect(
      matchesFileSignature(Buffer.from('RIFF....WAVE'), 'image/webp')
    ).toBe(false);
  });

  it('should refuse text renamed as an image or PDF', () => {
    const text = Buffer.from('not an image');
    expect(matchesFileSignature(text, 'image/png')).toBe(false);
    expect(matchesFileSignature(text, 'image/jpeg')).toBe(false);
    expect(matchesFileSignature(text, 'application/pdf')).toBe(false);
  });

  it('should refuse files shorter than the signature', () => {
    expect(matchesFileSignature(bytes(0x89, 0x50), 'image/png')).toBe(false);
    expect(matchesFileSignature(bytes(0xff), 'image/jpeg')).toBe(false);
    expect(matchesFileSignature(Buffer.from('%PD'), 'application/pdf')).toBe(
      false
    );
  });

  it('should accept a PDF header within the first 1 KB, not later', () => {
    const lead = Buffer.alloc(100, 0x20);
    expect(
      matchesFileSignature(Buffer.concat([lead, PDF]), 'application/pdf')
    ).toBe(true);
    const tooLate = Buffer.concat([Buffer.alloc(1024, 0x20), PDF]);
    expect(matchesFileSignature(tooLate, 'application/pdf')).toBe(false);
  });

  it('should not check types without a known signature', () => {
    expect(matchesFileSignature(Buffer.from('olá'), 'text/plain')).toBe(true);
  });
});

describe('validateFileContent', () => {
  it('should pass a real PNG', () => {
    expect(validateFileContent(PNG, 'image/png')).toEqual({ valid: true });
  });

  it('should explain a renamed file in Portuguese', () => {
    expect(
      validateFileContent(Buffer.from('<html>'), 'application/pdf')
    ).toEqual({
      valid: false,
      error:
        'O conteúdo do arquivo não é um PDF válido. Exporte o arquivo de novo como PDF.',
    });
    expect(validateFileContent(JPEG, 'image/png').error).toMatch(
      /não é um PNG válido/
    );
  });

  it('should still refuse empty files and executables first', () => {
    expect(validateFileContent(Buffer.alloc(0), 'image/png').error).toMatch(
      /vazio/
    );
    expect(
      validateFileContent(bytes(0x4d, 0x5a, 0, 0), 'image/png').error
    ).toMatch(/executável/);
  });

  it('should still refuse a real PDF carrying a script', () => {
    const pdfWithScript = Buffer.from('%PDF-1.7\n<script>alert(1)</script>');
    expect(validateFileContent(pdfWithScript, 'application/pdf').error).toMatch(
      /malicioso/
    );
  });
});
