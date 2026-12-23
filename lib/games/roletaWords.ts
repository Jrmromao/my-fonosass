import { WORD_BANK } from '@/lib/activities/wordBank';

export interface RoletaConfig {
  phoneme: string;
  label: string;
  words: string[];
}

/**
 * Configuração da Roleta dos Fonemas.
 *
 * As palavras vêm do banco canônico (`WORD_BANK`), a mesma fonte usada pelo
 * gerador de atividades. Para habilitar um fonema novo, adicione uma entrada
 * aqui; a rota /jogos/roleta/[fonema] é gerada automaticamente.
 */
export const ROLETA_CONFIGS: Record<string, RoletaConfig> = {
  s: {
    phoneme: 's',
    label: '/s/',
    words: WORD_BANK.S.map((entry) => entry.word.toLocaleLowerCase('pt-BR')),
  },
};

export const ROLETA_PHONEME_KEYS = Object.keys(ROLETA_CONFIGS);

export function getRoletaConfig(phoneme: string): RoletaConfig | null {
  return ROLETA_CONFIGS[phoneme.trim().toLowerCase()] ?? null;
}
