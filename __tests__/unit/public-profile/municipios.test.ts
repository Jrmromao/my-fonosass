import { citiesOf, findCityByCode, findCityBySlug } from '@/lib/geo/municipios';
import { UF_CODES, isUfCode } from '@/lib/geo/ufs';

describe('IBGE municipalities', () => {
  it('should have cities for every UF and about 5,570 in total', () => {
    const total = UF_CODES.reduce((n, uf) => {
      expect(citiesOf(uf).length).toBeGreaterThan(0);
      return n + citiesOf(uf).length;
    }, 0);
    expect(total).toBeGreaterThan(5500);
    expect(total).toBeLessThan(5650);
  });

  it('should find a city by IBGE code and by slug', () => {
    expect(findCityByCode('SC', 4205407)?.name).toBe('Florianópolis');
    expect(findCityBySlug('SC', 'concordia')?.code).toBe(4204301);
    expect(findCityBySlug('SP', 'sao-paulo')?.name).toBe('São Paulo');
  });

  it('should not find a city in the wrong UF', () => {
    expect(findCityByCode('SP', 4205407)).toBeUndefined();
    expect(citiesOf('XX')).toEqual([]);
  });

  it('should have unique slugs within each UF (city URLs must not collide)', () => {
    for (const uf of UF_CODES) {
      const slugs = citiesOf(uf).map((c) => c.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      expect(slugs.every(Boolean)).toBe(true);
    }
  });

  it('should validate UF codes', () => {
    expect(isUfCode('SC')).toBe(true);
    expect(isUfCode('sc')).toBe(false);
    expect(isUfCode(undefined)).toBe(false);
  });
});
