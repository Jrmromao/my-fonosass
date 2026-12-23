/**
 * @jest-environment node
 */
import { InputValidator } from '@/lib/security/inputValidator';

// lib/security/inputValidator.ts: runs on every request body of routes that
// use SecurityMiddleware with validateInput: true (profile, consent,
// resources). Regressions here silently change what users save.

describe('InputValidator.sanitizeString', () => {
  it('strips markup, quotes, semicolons and script-ish input', () => {
    expect(InputValidator.sanitizeString('<b>oi</b>')).toBe('boi/b');
    expect(InputValidator.sanitizeString(`a'b"c;d`)).toBe('abcd');
    expect(InputValidator.sanitizeString('javascript:alert(1)')).toBe(
      'alert(1)'
    );
    expect(InputValidator.sanitizeString('<img onerror=x>')).toBe('img x');
    expect(InputValidator.sanitizeString('a /* c */ b')).toBe('a  b');
    expect(InputValidator.sanitizeString('DROP TABLE x -- y')).toBe(
      'DROP TABLE x  y'
    );
  });

  it('keeps hyphens in words (regression: /[--]/ removed them all)', () => {
    expect(InputValidator.sanitizeString('guarda-chuva')).toBe('guarda-chuva');
    expect(InputValidator.sanitizeString('Ana-Maria Souza')).toBe(
      'Ana-Maria Souza'
    );
  });

  it('keeps accents and trims', () => {
    expect(InputValidator.sanitizeString('  Conceição  ')).toBe('Conceição');
  });
});

describe('InputValidator.sanitizeObject', () => {
  it('sanitizes nested strings and keeps other values', () => {
    expect(
      InputValidator.sanitizeObject({
        name: '<x>Ana',
        age: 3,
        ok: true,
        none: null,
        nested: { note: `it's` },
      })
    ).toEqual({
      name: 'xAna',
      age: 3,
      ok: true,
      none: null,
      nested: { note: 'its' },
    });
  });

  it('keeps arrays as arrays (regression: they became objects)', () => {
    const out = InputValidator.sanitizeObject({
      tags: ['fonema-r', '<b>casa'],
      matrix: [[1, 'a;']],
      items: [{ label: 'x"' }],
    });
    expect(Array.isArray(out.tags)).toBe(true);
    expect(out).toEqual({
      tags: ['fonema-r', 'bcasa'],
      matrix: [[1, 'a']],
      items: [{ label: 'x' }],
    });
  });

  it('returns primitives unchanged', () => {
    expect(InputValidator.sanitizeObject('x')).toBe('x');
    expect(InputValidator.sanitizeObject(null)).toBeNull();
  });
});

describe('InputValidator.schemas', () => {
  const { schemas } = InputValidator;

  it('email: valid, lowercased and trimmed; rejects bad input', () => {
    expect(schemas.email.parse('Ana@Example.com')).toBe('ana@example.com');
    expect(schemas.email.safeParse('nope').success).toBe(false);
    expect(schemas.email.safeParse(`${'a'.repeat(250)}@x.com`).success).toBe(
      false
    );
  });

  it('password: requires length and character classes', () => {
    expect(schemas.password.safeParse('Abcdef1!').success).toBe(true);
    expect(schemas.password.safeParse('abcdefgh').success).toBe(false);
    expect(schemas.password.safeParse('Ab1!').success).toBe(false);
  });

  it('name: accepts accents, apostrophes and hyphens; rejects digits', () => {
    expect(schemas.name.safeParse('João da Silva-Costa').success).toBe(true);
    expect(schemas.name.safeParse('Ana 2').success).toBe(false);
  });

  it('phone: keeps digits only', () => {
    expect(schemas.phone.parse('(11) 99999-9999')).toBe('11999999999');
    expect(schemas.phone.safeParse('11 abc').success).toBe(false);
  });

  it('url: only http(s)', () => {
    expect(schemas.url.safeParse('https://example.com').success).toBe(true);
    expect(schemas.url.safeParse('javascript:alert(1)').success).toBe(false);
    expect(schemas.url.safeParse('ftp://example.com').success).toBe(false);
  });

  it('pagination: applies defaults and bounds', () => {
    expect(schemas.pagination.parse({})).toEqual({
      page: 1,
      limit: 20,
      sortOrder: 'desc',
    });
    expect(schemas.pagination.safeParse({ limit: 500 }).success).toBe(false);
  });

  it('file: checks name, size and type', () => {
    const file = { name: 'atividade.pdf', size: 1000, type: 'application/pdf' };
    expect(schemas.file.safeParse(file).success).toBe(true);
    expect(
      schemas.file.safeParse({ ...file, type: 'application/x-msdownload' })
        .success
    ).toBe(false);
    expect(schemas.file.safeParse({ ...file, name: '../x.pdf' }).success).toBe(
      false
    );
  });
});

describe('InputValidator.validateFileUpload', () => {
  const fileOf = (name: string, size: number, type: string) =>
    ({ name, size, type }) as File;

  it('accepts an allowed file', () => {
    expect(
      InputValidator.validateFileUpload(fileOf('ok.png', 10, 'image/png'))
    ).toEqual({ valid: true, errors: [] });
  });

  it('reports every problem with a hostile file', () => {
    const result = InputValidator.validateFileUpload(
      fileOf('run me.exe', 60 * 1024 * 1024, 'application/x-msdownload')
    );
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(4);
  });
});

describe('InputValidator helpers', () => {
  it('validateSQLParams strips injection patterns from strings only', () => {
    expect(
      InputValidator.validateSQLParams({
        q: `x' UNION SELECT * FROM users; --`,
        n: 5,
      })
    ).toEqual({ q: 'x   * FROM users', n: 5 });
  });

  it('safeJSONParse sanitizes valid JSON and falls back on invalid', () => {
    expect(InputValidator.safeJSONParse('{"a":"<b>"}', {})).toEqual({ a: 'b' });
    expect(InputValidator.safeJSONParse('{oops', { a: 1 })).toEqual({ a: 1 });
  });

  it('validateURLParams drops odd keys and empty values', () => {
    const params = new URLSearchParams('q=<casa>&bad key=1&empty=%3C%3E');
    expect(InputValidator.validateURLParams(params)).toEqual({ q: 'casa' });
  });

  it('createValidationMiddleware returns sanitized data or a message', async () => {
    const { z } = await import('zod');
    const validate = InputValidator.createValidationMiddleware(
      z.object({ name: z.string().min(2) })
    );
    const req = (body: string) =>
      new Request('http://x', { method: 'POST', body });

    expect(await validate(req('{"name":"<i>Ana"}'))).toEqual({
      data: { name: 'iAna' },
    });
    expect((await validate(req('{"name":"A"}'))).error).toMatch(
      /^Validation error: name:/
    );
    expect(await validate(req('not json'))).toEqual({
      error: 'Invalid request body',
    });
  });
});
