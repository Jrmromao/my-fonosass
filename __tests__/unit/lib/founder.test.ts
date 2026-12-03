import { founderBio, founderExperience } from '@/lib/founder';

describe('founderBio', () => {
  it('builds the section text with name, CRFa, years, specialties and ABA', () => {
    expect(
      founderBio('Eliane Mota', 'CRFa 3-10032', new Date('2026-12-03'))
    ).toBe(
      'O Almanaque da Fala nasceu da vivência clínica de Eliane Mota, fonoaudióloga formada há 16 anos (CRFa 3-10032). Especialista em fala, linguagem, autismo e transtornos motores de fala, com formação em ABA.'
    );
  });

  it('updates the years with the calendar', () => {
    expect(
      founderBio('Eliane Mota', 'CRFa 3-10032', new Date('2027-02-01'))
    ).toContain('formada há 17 anos');
  });
});

describe('founderExperience', () => {
  it('says 16 years in 2026', () => {
    expect(founderExperience(new Date('2026-12-03'))).toBe(
      'Formada há 16 anos'
    );
  });

  it('advances with the calendar', () => {
    expect(founderExperience(new Date('2027-03-01'))).toBe(
      'Formada há 17 anos'
    );
  });

  it('uses the singular for one year', () => {
    expect(founderExperience(new Date('2011-06-01'))).toBe('Formada há 1 ano');
  });

  it('never goes negative', () => {
    expect(founderExperience(new Date('2005-01-01'))).toBe('Formada há 0 anos');
  });
});
