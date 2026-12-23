import { WORD_BANK } from '@/lib/activities/wordBank';
import {
  computeWheelRotation,
  pickNextIndex,
  segmentIndexAtPointer,
} from '@/lib/games/roleta';
import {
  getRoletaConfig,
  ROLETA_CONFIGS,
  ROLETA_PHONEME_KEYS,
} from '@/lib/games/roletaWords';

describe('Roleta dos fonemas', () => {
  describe('banco de palavras', () => {
    it('expõe o fonema /s/ como primeiro jogo', () => {
      expect(ROLETA_PHONEME_KEYS).toContain('s');
      const config = getRoletaConfig('s');
      expect(config).not.toBeNull();
      expect(config?.label).toBe('/s/');
    });

    it('normaliza o fonema na busca', () => {
      expect(getRoletaConfig(' S ')?.phoneme).toBe('s');
      expect(getRoletaConfig('inexistente')).toBeNull();
    });

    it('usa o banco canônico de palavras como fonte única', () => {
      const expected = WORD_BANK.S.map((entry) =>
        entry.word.toLocaleLowerCase('pt-BR')
      );
      expect(ROLETA_CONFIGS.s.words).toEqual(expected);
    });

    it('tem pelo menos 12 palavras únicas por fonema', () => {
      for (const key of ROLETA_PHONEME_KEYS) {
        const words = ROLETA_CONFIGS[key].words;
        expect(words.length).toBeGreaterThanOrEqual(12);
        const normalized = words.map((word) => word.trim().toLowerCase());
        expect(new Set(normalized).size).toBe(normalized.length);
      }
    });

    it('usa apenas letras minúsculas (com acentos) em português', () => {
      for (const key of ROLETA_PHONEME_KEYS) {
        for (const word of ROLETA_CONFIGS[key].words) {
          expect(word).toMatch(/^[a-záàâãéêíóôõúüç]+$/);
        }
      }
    });

    it('todas as palavras do /s/ têm grafia com som de /s/', () => {
      for (const word of ROLETA_CONFIGS.s.words) {
        expect(word).toMatch(/s|ç|c[ei]/);
      }
    });
  });

  describe('sorteio', () => {
    it('retorna -1 para lista vazia e 0 para lista unitária', () => {
      expect(pickNextIndex(0, null)).toBe(-1);
      expect(pickNextIndex(1, 0)).toBe(0);
    });

    it('nunca repete o índice anterior quando há mais de uma palavra', () => {
      for (let previous = 0; previous < 5; previous += 1) {
        for (let step = 0; step < 20; step += 1) {
          const random = () => step / 20;
          const next = pickNextIndex(5, previous, random);
          expect(next).not.toBe(previous);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThan(5);
        }
      }
    });

    it('aceita qualquer índice quando é o primeiro sorteio', () => {
      expect(pickNextIndex(4, null, () => 0)).toBe(0);
      expect(pickNextIndex(4, null, () => 0.99)).toBe(3);
    });
  });

  describe('roleta visual', () => {
    const count = ROLETA_CONFIGS.s.words.length;

    it('retorna índice -1 e não gira para lista vazia', () => {
      expect(
        computeWheelRotation({
          count: 0,
          previousIndex: null,
          currentRotation: 120,
        })
      ).toEqual({ rotation: 120, targetIndex: -1 });
      expect(segmentIndexAtPointer(0, 0)).toBe(-1);
    });

    it('sempre para no segmento sorteado sob o ponteiro', () => {
      let rotation = 0;
      let previous: number | null = null;

      for (let step = 0; step < 60; step += 1) {
        const random = () => ((step * 37) % 100) / 100;
        const result = computeWheelRotation({
          count,
          previousIndex: previous,
          currentRotation: rotation,
          random,
        });

        expect(result.targetIndex).toBeGreaterThanOrEqual(0);
        expect(result.targetIndex).toBeLessThan(count);
        expect(segmentIndexAtPointer(result.rotation, count)).toBe(
          result.targetIndex
        );
        if (previous !== null) {
          expect(result.targetIndex).not.toBe(previous);
        }
        expect(result.rotation).toBeGreaterThan(rotation + 5 * 360 - 1);

        rotation = result.rotation;
        previous = result.targetIndex;
      }
    });

    it('funciona também com rotação negativa ou acumulada', () => {
      const result = computeWheelRotation({
        count,
        previousIndex: 3,
        currentRotation: -725,
        random: () => 0.42,
      });
      expect(segmentIndexAtPointer(result.rotation, count)).toBe(
        result.targetIndex
      );
      expect(result.rotation).toBeGreaterThan(-725);
    });
  });
});
