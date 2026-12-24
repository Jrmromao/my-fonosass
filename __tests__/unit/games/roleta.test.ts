import { WORD_BANK } from '@/lib/activities/wordBank';
import {
  computeWheelRotation,
  countBoundaryCrossings,
  createCubicBezierEasing,
  pickNextIndex,
  segmentIndexAtPointer,
} from '@/lib/games/roleta';
import {
  getRoletaConfig,
  ROLETA_CONFIGS,
  ROLETA_OPTIONS,
  ROLETA_PHONEME_KEYS,
} from '@/lib/games/roletaWords';

describe('Roleta dos fonemas', () => {
  describe('banco de palavras', () => {
    it('expõe o fonema /s/ com a notação correta', () => {
      expect(ROLETA_PHONEME_KEYS).toContain('s');
      const config = getRoletaConfig('s');
      expect(config).not.toBeNull();
      expect(config?.label).toBe('/s/');
    });

    it('normaliza o fonema na busca', () => {
      expect(getRoletaConfig(' S ')?.phoneme).toBe('s');
      expect(getRoletaConfig('inexistente')).toBeNull();
    });

    it('expõe todos os fonemas do banco canônico para o seletor', () => {
      const slugs = ROLETA_PHONEME_KEYS;
      expect(new Set(slugs).size).toBe(slugs.length);
      expect(slugs).toEqual(
        expect.arrayContaining([
          'k',
          'g',
          'ch',
          'j',
          's',
          'z',
          'l',
          'lh',
          'r-forte',
          'r-fraco',
        ])
      );
      expect(ROLETA_OPTIONS.map((option) => option.slug)).toEqual(slugs);
      expect(ROLETA_OPTIONS).toHaveLength(10);
      expect(ROLETA_OPTIONS.find((o) => o.slug === 'r-forte')?.label).toBe(
        'R forte (/R/)'
      );
      expect(getRoletaConfig('r-forte')?.label).toBe('/R/');
      expect(getRoletaConfig('r-fraco')?.label).toBe('/r/');
    });

    it('usa o banco canônico de palavras como fonte única', () => {
      const pairs: [string, keyof typeof WORD_BANK][] = [
        ['s', 'S'],
        ['z', 'Z'],
        ['ch', 'CH'],
        ['r-forte', 'R'],
        ['r-fraco', 'r'],
      ];
      for (const [slug, bankKey] of pairs) {
        const expected = WORD_BANK[bankKey].map((entry) =>
          entry.word.toLocaleLowerCase('pt-BR')
        );
        expect(ROLETA_CONFIGS[slug].words).toEqual(expected);
      }
    });

    it('tem pelo menos 10 palavras únicas por fonema', () => {
      for (const key of ROLETA_PHONEME_KEYS) {
        const words = ROLETA_CONFIGS[key].words;
        expect(words.length).toBeGreaterThanOrEqual(10);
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

  describe('som e movimento do ponteiro', () => {
    const count = ROLETA_CONFIGS.s.words.length;

    it('conta os limites de segmento cruzados pelo ponteiro', () => {
      // 17 segmentos -> span = 360/17 ≈ 21.176°
      const segmentSpan = 360 / 17;
      expect(countBoundaryCrossings(0, 0, 17)).toBe(0);
      expect(countBoundaryCrossings(100, 50, 17)).toBe(0);
      expect(countBoundaryCrossings(0, segmentSpan, 17)).toBe(1);
      expect(countBoundaryCrossings(0, segmentSpan * 3 - 0.01, 17)).toBe(2);
      expect(countBoundaryCrossings(0, 360, 17)).toBe(17);
      expect(countBoundaryCrossings(360, 720, 17)).toBe(17);
      expect(countBoundaryCrossings(0, 100, 0)).toBe(0);
    });

    it('soma os cliques do giro completo e para exatamente no alvo', () => {
      const easing = createCubicBezierEasing(0.12, 0.8, 0.16, 1);
      const result = computeWheelRotation({
        count,
        previousIndex: null,
        currentRotation: 0,
        random: () => 0.3,
      });

      let previous = 0;
      let crossings = 0;
      for (let frame = 1; frame <= 240; frame += 1) {
        const angle = result.rotation * easing(frame / 240);
        crossings += countBoundaryCrossings(previous, angle, count);
        previous = angle;
      }

      // ~5–6 voltas completas: cada volta cruza os 17 pinos
      expect(crossings).toBeGreaterThanOrEqual(5 * count);
      expect(crossings).toBeLessThanOrEqual(6 * count + 1);
      expect(previous).toBeCloseTo(result.rotation, 6);
    });

    it('easing cúbico tem extremos 0 e 1 e é monotônico', () => {
      const easing = createCubicBezierEasing(0.12, 0.8, 0.16, 1);
      expect(easing(0)).toBe(0);
      expect(easing(1)).toBe(1);
      expect(easing(-0.5)).toBe(0);
      expect(easing(1.5)).toBe(1);

      let previous = 0;
      for (let step = 1; step <= 50; step += 1) {
        const value = easing(step / 50);
        expect(value).toBeGreaterThanOrEqual(previous);
        expect(value).toBeLessThanOrEqual(1);
        previous = value;
      }
      expect(easing(0.5)).toBeGreaterThan(0.5);
    });
  });
});
