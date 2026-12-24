import { normalizeCrfa } from '@/lib/public-profile/crfa';

describe('normalizeCrfa', () => {
  it.each([
    ['3-11387', '3-11387'],
    ['CRFa 3-11387', '3-11387'],
    ['crfa: 2-10493', '2-10493'],
    ['Crefono 3 11387', '3-11387'],
    ['3/11387', '3-11387'],
    ['2-9610-7', '2-9610-7'],
    ['  2.18320 ', '2-18320'],
  ])('should normalize %p to %p', (input, expected) => {
    expect(normalizeCrfa(input)).toBe(expected);
  });

  it.each([
    '',
    'abc',
    '11387',
    '0-11387',
    '10-11387',
    '3-12',
    '3-1234567',
    'CRFa 9955/SC',
  ])('should reject %p', (input) => {
    expect(normalizeCrfa(input)).toBeNull();
  });
});
