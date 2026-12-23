import { looksLikeMarkdown } from '@/lib/looksLikeMarkdown';

describe('looksLikeMarkdown', () => {
  it('detects section titles, lists, bold and links', () => {
    expect(
      looksLikeMarkdown('## Como o fonema /p/ é produzido\n\nTexto.')
    ).toBe(true);
    expect(looksLikeMarkdown('- pato\n- pipoca')).toBe(true);
    expect(looksLikeMarkdown('1. Comece pela percepção')).toBe(true);
    expect(looksLikeMarkdown('Por volta dos **2 anos**.')).toBe(true);
    expect(looksLikeMarkdown('Veja o [blog](/blog).')).toBe(true);
  });

  it('leaves ordinary text alone', () => {
    expect(looksLikeMarkdown('')).toBe(false);
    expect(looksLikeMarkdown('O /p/ é um som plosivo bilabial surdo.')).toBe(
      false
    );
    expect(looksLikeMarkdown('Fonema /R/ forte, como em "rato".')).toBe(false);
    expect(looksLikeMarkdown('Nota 10 - ótima atividade')).toBe(false);
    expect(looksLikeMarkdown('#hashtag sem espaço')).toBe(false);
  });
});
