import {
  formatAddress,
  formatCep,
  mapsUrl,
  normalizeCep,
} from '@/lib/clinics/address';
import { formatCnpj, normalizeCnpj } from '@/lib/clinics/cnpj';

describe('normalizeCnpj', () => {
  it('should accept a valid numeric CNPJ with or without punctuation', () => {
    expect(normalizeCnpj('11.222.333/0001-81')).toBe('11222333000181');
    expect(normalizeCnpj('11222333000181')).toBe('11222333000181');
    expect(normalizeCnpj(' 11 222 333 0001 81 ')).toBe('11222333000181');
  });

  it('should accept the alphanumeric CNPJ issued since July 2026', () => {
    // Example published by the Receita Federal for the new format.
    expect(normalizeCnpj('12.ABC.345/01DE-35')).toBe('12ABC34501DE35');
    expect(normalizeCnpj('12abc34501de35')).toBe('12ABC34501DE35');
  });

  it('should reject wrong check digits, wrong length, repeated digits and letters in the check digits', () => {
    expect(normalizeCnpj('11.222.333/0001-82')).toBeNull();
    expect(normalizeCnpj('12.ABC.345/01DE-36')).toBeNull();
    expect(normalizeCnpj('1122233300018')).toBeNull();
    expect(normalizeCnpj('00000000000000')).toBeNull();
    expect(normalizeCnpj('11111111111111')).toBeNull();
    expect(normalizeCnpj('12ABC34501DEAB')).toBeNull();
    expect(normalizeCnpj('')).toBeNull();
  });

  it('should format both kinds', () => {
    expect(formatCnpj('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatCnpj('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
  });
});

describe('CEP and address', () => {
  const address = {
    street: 'Rua Dr. Maruri',
    number: '1200',
    complement: 'Sala 3',
    neighborhood: 'Centro',
    cityName: 'Concórdia',
    uf: 'SC',
    cep: '89700000',
  };

  it('should normalize and format the CEP', () => {
    expect(normalizeCep('89.700-000')).toBe('89700000');
    expect(normalizeCep('8970000')).toBeNull();
    expect(normalizeCep('00000000')).toBeNull();
    expect(formatCep('89700000')).toBe('89700-000');
  });

  it('should format the full address with the complement', () => {
    expect(formatAddress(address)).toBe(
      'Rua Dr. Maruri, 1200, Sala 3 - Centro, Concórdia - SC, 89700-000'
    );
    expect(formatAddress({ ...address, complement: null })).toBe(
      'Rua Dr. Maruri, 1200 - Centro, Concórdia - SC, 89700-000'
    );
  });

  it('should build a Google Maps search link without the complement, URL-encoded', () => {
    const url = new URL(mapsUrl(address));
    expect(url.origin + url.pathname).toBe(
      'https://www.google.com/maps/search/'
    );
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('query')).toBe(
      'Rua Dr. Maruri, 1200 - Centro, Concórdia - SC, 89700-000'
    );
    expect(mapsUrl(address)).not.toContain(' ');
  });
});
