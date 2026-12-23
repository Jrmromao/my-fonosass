export interface RoletaConfig {
  phoneme: string;
  label: string;
  words: string[];
}

/**
 * Banco de palavras da Roleta dos Fonemas.
 *
 * Lista inicial do protótipo para o fonema /s/ (s inicial, ss, ç e c antes de
 * e/i). Deve ser revisada pela fonoaudióloga responsável antes da divulgação.
 */
export const ROLETA_CONFIGS: Record<string, RoletaConfig> = {
  s: {
    phoneme: 's',
    label: '/s/',
    words: [
      'sapo',
      'sapato',
      'suco',
      'sopa',
      'sofá',
      'sino',
      'semente',
      'salada',
      'saia',
      'passarinho',
      'travesseiro',
      'pêssego',
      'vassoura',
      'cebola',
      'cereja',
      'cidade',
      'cinema',
      'bicicleta',
      'coração',
      'dança',
      'carroça',
      'pedaço',
    ],
  },
};

export const ROLETA_PHONEME_KEYS = Object.keys(ROLETA_CONFIGS);

export function getRoletaConfig(phoneme: string): RoletaConfig | null {
  return ROLETA_CONFIGS[phoneme.trim().toLowerCase()] ?? null;
}
