import {
  handleProblem,
  isValidHandle,
  normalizeHandle,
  suggestHandle,
} from '@/lib/public-profile/handle';
import { profilePath } from '@/lib/public-profile/options';
import { slugify } from '@/lib/text/slugify';

describe('normalizeHandle', () => {
  it('should drop the @, trim and lowercase', () => {
    expect(normalizeHandle('  @Ana.Souza ')).toBe('ana.souza');
    expect(normalizeHandle('@@fono_ana')).toBe('fono_ana');
  });
});

describe('handleProblem', () => {
  it.each(['ana', 'ana.souza', 'fono_ana', 'ana.souza.2', 'a'.repeat(30)])(
    'should accept %p',
    (handle) => {
      expect(handleProblem(handle)).toBeNull();
      expect(isValidHandle(handle)).toBe(true);
    }
  );

  it.each([
    ['ab', /3 a 30/],
    ['a'.repeat(31), /3 a 30/],
    ['ana souza', /letras sem acento/],
    ['açaí', /letras sem acento/],
    ['ana-souza', /letras sem acento/],
    ['Ana', /letras sem acento/],
    ['.ana', /ponto/],
    ['ana.', /ponto/],
    ['ana..souza', /ponto/],
    ['admin', /não está disponível/],
    ['almanaquedafala', /não está disponível/],
    ['painel', /não está disponível/],
  ])('should reject %p', (handle, message) => {
    expect(handleProblem(handle)).toMatch(message);
  });
});

describe('suggestHandle', () => {
  it('should build a valid handle from the display name', () => {
    expect(suggestHandle('Dra. Ana Luíza Souza')).toBe('ana.luiza.souza');
    expect(suggestHandle('Fono Camila Vitória')).toBe('camila.vitoria');
  });

  it('should stay within 30 characters and stay valid', () => {
    const handle = suggestHandle(
      'Maria Aparecida Fernandes de Albuquerque Cavalcanti'
    );
    expect(handle.length).toBeLessThanOrEqual(30);
    expect(isValidHandle(handle)).toBe(true);
  });

  it('should always return a valid handle, even from a short or odd name', () => {
    for (const name of ['Li', '***', 'Fono', 'Dra.']) {
      expect([name, isValidHandle(suggestHandle(name))]).toEqual([name, true]);
    }
  });
});

describe('profilePath', () => {
  it('should be the Instagram-style @ URL', () => {
    expect(profilePath('ana.souza')).toBe('/@ana.souza');
  });
});

describe('slugify', () => {
  it('should remove accents and punctuation (city URLs)', () => {
    expect(slugify('São José dos Pinhais')).toBe('sao-jose-dos-pinhais');
    expect(slugify("Alta Floresta D'Oeste")).toBe('alta-floresta-d-oeste');
    expect(slugify('***')).toBe('');
  });
});
