import { FAQ_CATEGORIES, FAQ_DATA, faqJsonLd } from '@/lib/faq';

const allEntries = FAQ_CATEGORIES.flatMap((c) => FAQ_DATA[c]);
const find = (question: RegExp) =>
  allEntries.find((e) => question.test(e.question));

describe('FAQ content (QA review)', () => {
  it('answers the free-trial question with "Sim", as the landing FAQ does', () => {
    const entry = find(/experimentar antes de assinar/);
    expect(entry).toBeDefined();
    expect(entry?.answer.startsWith('Sim.')).toBe(true);
    expect(find(/Existe período de teste/)).toBeUndefined();
  });

  it('lists "outros" among the library themes', () => {
    expect(find(/Quais fonemas e tipos/)?.answer).toContain(
      'alfabeto e outros'
    );
  });

  it('does not promise a response deadline in the privacy answer', () => {
    expect(find(/dados pessoais/)?.answer).not.toMatch(/15 dias/);
  });

  it('keeps the withdrawal right out of the FAQ (shown at purchase and in the Termos)', () => {
    expect(find(/reembolso/)).toBeUndefined();
  });

  it('opens the platform to parents and not only to speech therapists', () => {
    const audience = find(/Para quem é a plataforma/)?.answer ?? '';
    expect(audience).not.toMatch(/18 anos/);
    expect(audience).toMatch(/desenvolvimento infantil/);
    expect(find(/mãe ou pai/)?.answer.startsWith('Pode.')).toBe(true);
  });

  it('publishes every entry in the FAQPage structured data', () => {
    expect(faqJsonLd().mainEntity).toHaveLength(allEntries.length);
  });
});
