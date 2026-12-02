/**
 * @jest-environment node
 */
import {
  generateCsrfToken,
  sanitizeHtml,
  sanitizeInput,
  sanitizeSqlInput,
  sanitizeUrl,
  validateCsrfToken,
} from '@/lib/security/inputValidation';

// lib/security/inputValidation.ts: used by the admin activity editor and the
// activity actions to clean names and descriptions before saving.

describe('sanitizeHtml', () => {
  it('escapes every HTML-significant character, ampersand first', () => {
    expect(sanitizeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#x27;&amp;&#x27;&lt;&#x2F;a&gt;'
    );
  });
});

describe('sanitizeUrl', () => {
  it('keeps http(s) URLs and rejects other protocols or junk', () => {
    expect(sanitizeUrl('https://example.com/a?b=1')).toBe(
      'https://example.com/a?b=1'
    );
    expect(sanitizeUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeUrl('data:text/html,x')).toBe('');
    expect(sanitizeUrl('not a url')).toBe('');
  });
});

describe('sanitizeSqlInput', () => {
  it('removes quotes, comments and SQL keywords', () => {
    expect(sanitizeSqlInput(`1'; DROP TABLE users; --`)).toBe(
      '1  TABLE users '
    );
    expect(sanitizeSqlInput('a /* b */ c')).toBe('a  b  c');
    expect(sanitizeSqlInput('Union Select')).toBe(' ');
  });

  it('keeps hyphens and words that only contain keywords', () => {
    expect(sanitizeSqlInput('guarda-chuva selecionado')).toBe(
      'guarda-chuva selecionado'
    );
  });
});

describe('sanitizeInput', () => {
  it('trims, limits length and removes angle brackets and handlers', () => {
    expect(sanitizeInput('  <b onclick=x>Casa</b>  ')).toBe('b xCasa/b');
    expect(sanitizeInput('a'.repeat(20), 5)).toBe('aaaaa');
    expect(sanitizeInput('JavaScript:alert(1) vbscript:x')).toBe('alert(1) x');
  });

  it('keeps normal pt-BR text intact', () => {
    expect(sanitizeInput('Atividade de "fonema" /s/, nível 2 - fácil')).toBe(
      'Atividade de "fonema" /s/, nível 2 - fácil'
    );
  });
});

describe('CSRF helpers', () => {
  it('generates 64-char hex tokens that differ', () => {
    const a = generateCsrfToken();
    const b = generateCsrfToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });

  it('validates only an identical 64-char token', () => {
    const token = generateCsrfToken();
    expect(validateCsrfToken(token, token)).toBe(true);
    expect(validateCsrfToken(token, generateCsrfToken())).toBe(false);
    expect(validateCsrfToken('short', 'short')).toBe(false);
  });
});
