// Suggested structure for the public text of a topic page (/atividades/...),
// inserted by the admin editor. Sections follow what parents and clinicians
// search for. Every "[Escreva aqui: ...]" must be replaced before saving: the
// API refuses text that still has one. Client-safe.

export const TEMPLATE_PLACEHOLDER = /\[Escreva aqui/i;

/**
 * Markdown skeleton for a topic. `noun` names it inside a sentence and keeps
 * the clinical notation as is: "o fonema /R/ forte", "o arquifonema /S/",
 * "cores". Never lowercase it: /R/ and /r/ are different sounds.
 */
export function topicPublicTemplate(noun: string, isPhoneme: boolean): string {
  if (!isPhoneme) {
    return `## Para que servem as atividades de ${noun}

[Escreva aqui: objetivos de linguagem trabalhados e para que idade.]

## Como usar na sessão

[Escreva aqui: sugestões de condução e de adaptação por nível.]

## Como os pais podem continuar em casa

[Escreva aqui: 2 ou 3 orientações simples para a família.]
`;
  }
  return `## Como ${noun} é produzido

[Escreva aqui: ponto e modo de articulação em linguagem simples.]

## Trocas e dificuldades mais comuns

[Escreva aqui: substituições, omissões e distorções típicas, com exemplos.]

## Quando costuma ser adquirido

[Escreva aqui: faixa de idade esperada e quando procurar avaliação.]

## Palavras para treinar

- **No início:** [Escreva aqui: 4 a 6 palavras]
- **No meio:** [Escreva aqui: 4 a 6 palavras]
- **No fim:** [Escreva aqui: 4 a 6 palavras, se o som aparece no fim]

## Como usar as atividades na sessão

[Escreva aqui: sequência sugerida e como adaptar por idade.]
`;
}
