import {
  formatWhatsapp,
  normalizeWhatsapp,
  whatsappLink,
} from '@/lib/public-profile/whatsapp';

describe('normalizeWhatsapp', () => {
  it.each([
    ['(48) 99192-7516', '48991927516'],
    ['48991927516', '48991927516'],
    ['+55 48 99192-7516', '48991927516'],
    ['55 (11) 98765-4321', '11987654321'],
    ['(49) 3442-4195', '4934424195'],
  ])('should accept %p as %p', (input, expected) => {
    expect(normalizeWhatsapp(input)).toBe(expected);
  });

  it.each([
    ['', 'empty'],
    ['(47) 9689-2912', 'mobile missing the leading 9'],
    ['(20) 99999-9999', 'DDD that does not exist'],
    ['(48) 89999-9999', '11 digits not starting with 9'],
    ['(48) 6999-9999', 'landline starting with 6'],
    ['048991927516', 'trunk prefix'],
    ['12345', 'too short'],
  ])('should reject %p (%s)', (input) => {
    expect(normalizeWhatsapp(input)).toBeNull();
  });
});

describe('formatWhatsapp', () => {
  it('should format mobile and landline numbers', () => {
    expect(formatWhatsapp('48991927516')).toBe('(48) 99192-7516');
    expect(formatWhatsapp('4934424195')).toBe('(49) 3442-4195');
  });
});

describe('whatsappLink', () => {
  it('should build a wa.me link with the country code', () => {
    expect(whatsappLink('48991927516')).toBe('https://wa.me/5548991927516');
  });

  it('should encode the pre-filled message', () => {
    expect(whatsappLink('48991927516', 'Olá, tudo bem?')).toBe(
      'https://wa.me/5548991927516?text=Ol%C3%A1%2C%20tudo%20bem%3F'
    );
  });
});
