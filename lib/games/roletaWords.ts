import { WORD_BANK, type PhonemeKey } from '@/lib/activities/wordBank';

export interface RoletaConfig {
  /** Slug da rota (/jogos/roleta/[phoneme]). */
  phoneme: string;
  /** Notação exibida entre barras, ex.: /s/, /R/. */
  label: string;
  /** Texto da opção no seletor de fonemas (padrão: label). */
  optionLabel: string;
  words: string[];
}

export interface RoletaOption {
  slug: string;
  label: string;
}

/**
 * Ordem dos fonemas no seletor: pares surdo/sonoro, laterais e as duas
 * variantes de R (convenção clínica do app: /R/ forte e /r/ fraco).
 */
const PHONEME_ENTRIES: {
  slug: string;
  bankKey: PhonemeKey;
  label: string;
  optionLabel?: string;
}[] = [
  { slug: 'k', bankKey: 'K', label: '/k/' },
  { slug: 'g', bankKey: 'G', label: '/g/' },
  { slug: 'ch', bankKey: 'CH', label: '/ch/' },
  { slug: 'j', bankKey: 'J', label: '/j/' },
  { slug: 's', bankKey: 'S', label: '/s/' },
  { slug: 'z', bankKey: 'Z', label: '/z/' },
  { slug: 'l', bankKey: 'L', label: '/l/' },
  { slug: 'lh', bankKey: 'LH', label: '/lh/' },
  { slug: 'r-forte', bankKey: 'R', label: '/R/', optionLabel: 'R forte (/R/)' },
  { slug: 'r-fraco', bankKey: 'r', label: '/r/', optionLabel: 'R fraco (/r/)' },
];

const toDisplayWord = (word: string) => word.trim().toLocaleLowerCase('pt-BR');

/**
 * Configuração da Roleta dos Fonemas.
 *
 * As palavras vêm do banco canônico (`WORD_BANK`), a mesma fonte usada pelo
 * gerador de atividades. Para habilitar um fonema novo, adicione uma entrada
 * em PHONEME_ENTRIES; a rota /jogos/roleta/[fonema] é gerada automaticamente.
 */
export const ROLETA_CONFIGS: Record<string, RoletaConfig> = Object.fromEntries(
  PHONEME_ENTRIES.map(({ slug, bankKey, label, optionLabel }) => [
    slug,
    {
      phoneme: slug,
      label,
      optionLabel: optionLabel ?? label,
      words: WORD_BANK[bankKey].map((entry) => toDisplayWord(entry.word)),
    },
  ])
);

export const ROLETA_PHONEME_KEYS = Object.keys(ROLETA_CONFIGS);

export const ROLETA_OPTIONS: RoletaOption[] = PHONEME_ENTRIES.map(
  ({ slug, bankKey, label, optionLabel }) => ({
    slug,
    label: optionLabel ?? label,
  })
);

export function getRoletaConfig(phoneme: string): RoletaConfig | null {
  return ROLETA_CONFIGS[phoneme.trim().toLowerCase()] ?? null;
}
