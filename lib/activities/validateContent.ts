/**
 * Validation + repair for AI-generated activity content.
 *
 * Gemini frequently returns activities that "don't make sense": word-search
 * grids that don't actually contain the listed words, words that don't contain
 * the target phoneme, wrong item counts, etc. These helpers validate the
 * structured JSON the model returns and, for word searches, rebuild the grid
 * deterministically so the hidden words are guaranteed to be findable.
 */

export type ActivityType = 'FIND_CIRCLE' | 'WORD_SEARCH' | 'BOARD_GAME';

import {
  carriesPhoneme,
  getBankWords,
  getDistractors,
  isPhonemeKey,
  type Position,
  type Theme,
} from './wordBank';

export type RawActivity = {
  titulo?: unknown;
  instrucoes?: unknown;
  items?: unknown;
  answers?: unknown;
  grid?: unknown;
};

export type ValidatedActivity = {
  titulo: string;
  instrucoes: string;
  items: string[];
  answers?: string[];
  grid?: string[][];
};

export class ActivityValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActivityValidationError';
  }
}

/** Normalize a word: uppercase, trimmed, accents removed for comparison. */
function normalize(word: string): string {
  return word
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .toUpperCase()
    .trim();
}

/**
 * Does a word contain the target phoneme?
 *
 * Delegates to `carriesPhoneme` in wordBank — THE single source of truth. For
 * curated phonemes the vetted bank is authoritative (clinical decision B:
 * phoneme-sound, not grapheme), so ROSA/CASA do NOT count as /S/; only for
 * non-curated phonemes does a lenient grapheme heuristic apply. Distractor
 * selection uses the same function, which is what keeps answers and distractors
 * from contradicting each other (Problem 1).
 */
function containsPhoneme(word: string, phoneme: string): boolean {
  return carriesPhoneme(word, phoneme);
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0
  );
}

/**
 * Validate the LLM output for FIND_CIRCLE and BOARD_GAME activities.
 * Throws ActivityValidationError when the content is unusable so the caller
 * can retry generation.
 */
export function validateWordListActivity(
  raw: RawActivity,
  opts: {
    type: ActivityType;
    phoneme: string;
    minPhonemeWords: number;
    minTotalItems: number;
    age?: number;
    position?: Position;
    theme?: Theme;
  }
): ValidatedActivity {
  const titulo = typeof raw.titulo === 'string' ? raw.titulo.trim() : '';
  const instrucoes =
    typeof raw.instrucoes === 'string' ? raw.instrucoes.trim() : '';
  const items = asStringArray(raw.items);
  const age = opts.age ?? 8;
  const curated = isPhonemeKey(opts.phoneme);

  if (!titulo) throw new ActivityValidationError('Título ausente ou inválido');
  if (!instrucoes)
    throw new ActivityValidationError('Instruções ausentes ou inválidas');

  // Dedupe (case/accent-insensitive) — repeated words make a bad activity.
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of items) {
    const key = normalize(item);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item.trim());
    }
  }

  // Split the AI's words into phoneme-words and distractors.
  // When the phoneme is curated, containsPhoneme defers to the vetted bank for
  // known words; unknown words fall through to the heuristic. When a position
  // or theme is targeted, an AI word only counts as a phoneme-word if the bank
  // vouches for it under that constraint (otherwise we can't trust it fits).
  const fitsConstraint = (w: string): boolean => {
    if (!containsPhoneme(w, opts.phoneme)) return false;
    if (!curated || (!opts.position && !opts.theme)) return true;
    // Constrained request: only accept words the bank confirms for the cell.
    return getBankWords(opts.phoneme, {
      age: 99,
      position: opts.position,
      theme: opts.theme,
    })
      .map((x) => normalize(x))
      .includes(normalize(w));
  };

  let phonemeWords = unique.filter((w) => fitsConstraint(w));
  let distractors = unique.filter((w) => !containsPhoneme(w, opts.phoneme));

  // Backfill from the curated bank when the AI didn't supply enough valid
  // phoneme words — guarantees phonetically-correct content instead of failing.
  if (curated && phonemeWords.length < opts.minPhonemeWords) {
    const needed = opts.minPhonemeWords - phonemeWords.length;
    const extra = getBankWords(opts.phoneme, {
      age,
      limit: needed,
      exclude: phonemeWords,
      position: opts.position,
      theme: opts.theme,
    });
    phonemeWords = [...phonemeWords, ...extra];
  }

  if (phonemeWords.length < opts.minPhonemeWords) {
    throw new ActivityValidationError(
      `Esperado ao menos ${opts.minPhonemeWords} palavras com o fonema /${opts.phoneme}/, encontrado ${phonemeWords.length}`
    );
  }

  // FIND_CIRCLE needs distractors too; backfill those from the bank as well.
  if (opts.type === 'FIND_CIRCLE') {
    const distractorsNeeded = opts.minTotalItems - opts.minPhonemeWords;
    if (curated && distractors.length < distractorsNeeded) {
      const extra = getDistractors(opts.phoneme, {
        age,
        limit: distractorsNeeded - distractors.length,
        exclude: [...phonemeWords, ...distractors],
        position: opts.position,
        theme: opts.theme,
      });
      distractors = [...distractors, ...extra];
    }
    const phonemePart = phonemeWords.slice(0, opts.minPhonemeWords);
    const distractorPart = distractors.slice(0, distractorsNeeded);
    const combined = [...phonemePart, ...distractorPart];
    if (combined.length < opts.minTotalItems) {
      throw new ActivityValidationError(
        `Não foi possível montar ${opts.minTotalItems} itens (${combined.length} disponíveis)`
      );
    }
    // Shuffle so correct answers aren't all grouped at the top.
    for (let i = combined.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [combined[i], combined[j]] = [combined[j], combined[i]];
    }
    return { titulo, instrucoes, items: combined, answers: phonemePart };
  }

  // BOARD_GAME: all items should be phoneme words.
  const boardItems = phonemeWords.slice(
    0,
    Math.max(opts.minTotalItems, opts.minPhonemeWords)
  );
  if (boardItems.length < opts.minTotalItems) {
    throw new ActivityValidationError(
      `Esperado ao menos ${opts.minTotalItems} itens, recebido ${boardItems.length}`
    );
  }
  return { titulo, instrucoes, items: boardItems, answers: boardItems };
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Deterministically build a word-search grid that is GUARANTEED to contain all
 * of the given words (horizontal and vertical only). Returns null when a word
 * can't be placed after a reasonable number of attempts so the caller can
 * drop it or regenerate.
 */
export function buildWordSearchGrid(
  words: string[],
  size = 10
): { grid: string[][]; placed: string[] } {
  const grid: (string | null)[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null)
  );
  const placed: string[] = [];

  const canPlace = (
    word: string,
    row: number,
    col: number,
    horizontal: boolean
  ): boolean => {
    for (let i = 0; i < word.length; i++) {
      const r = horizontal ? row : row + i;
      const c = horizontal ? col + i : col;
      if (r >= size || c >= size) return false;
      const existing = grid[r][c];
      if (existing !== null && existing !== word[i]) return false;
    }
    return true;
  };

  const place = (
    word: string,
    row: number,
    col: number,
    horizontal: boolean
  ) => {
    for (let i = 0; i < word.length; i++) {
      const r = horizontal ? row : row + i;
      const c = horizontal ? col + i : col;
      grid[r][c] = word[i];
    }
  };

  // Longest words first — they are the hardest to place.
  const ordered = [...words]
    .map((w) => normalize(w).replace(/[^A-Z]/g, ''))
    .filter((w) => w.length > 0 && w.length <= size)
    .sort((a, b) => b.length - a.length);

  for (const word of ordered) {
    let done = false;
    for (let attempt = 0; attempt < 200 && !done; attempt++) {
      const horizontal = Math.random() < 0.5;
      const row = Math.floor(Math.random() * size);
      const col = Math.floor(Math.random() * size);
      if (canPlace(word, row, col, horizontal)) {
        place(word, row, col, horizontal);
        placed.push(word);
        done = true;
      }
    }
    // If a word truly can't fit, skip it rather than produce a broken grid.
  }

  // Fill the blanks with random letters.
  const finalGrid: string[][] = grid.map((row) =>
    row.map(
      (cell) => cell ?? ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
    )
  );

  return { grid: finalGrid, placed };
}

/**
 * Validate a WORD_SEARCH activity. We ignore any grid the model produced and
 * rebuild it ourselves so the hidden words are always findable.
 */
export function validateWordSearchActivity(
  raw: RawActivity,
  opts: { phoneme: string; minWords: number; gridSize?: number; age?: number }
): ValidatedActivity {
  const titulo = typeof raw.titulo === 'string' ? raw.titulo.trim() : '';
  const instrucoes =
    typeof raw.instrucoes === 'string' ? raw.instrucoes.trim() : '';
  const items = asStringArray(raw.items);
  const age = opts.age ?? 8;
  const curated = isPhonemeKey(opts.phoneme);

  if (!titulo) throw new ActivityValidationError('Título ausente ou inválido');
  if (!instrucoes)
    throw new ActivityValidationError('Instruções ausentes ou inválidas');

  // Keep only words that contain the phoneme and fit in the grid.
  const size = opts.gridSize ?? 10;
  const seen = new Set<string>();
  const words: string[] = [];
  for (const item of items) {
    const clean = normalize(item).replace(/[^A-Z]/g, '');
    if (clean.length === 0 || clean.length > size) continue;
    if (seen.has(clean)) continue;
    if (!containsPhoneme(item, opts.phoneme)) continue;
    seen.add(clean);
    words.push(clean);
  }

  // Backfill from the curated bank when the AI didn't supply enough valid words.
  if (curated && words.length < opts.minWords) {
    const extra = getBankWords(opts.phoneme, {
      age,
      exclude: words,
    });
    for (const w of extra) {
      const clean = normalize(w).replace(/[^A-Z]/g, '');
      if (clean.length === 0 || clean.length > size || seen.has(clean))
        continue;
      seen.add(clean);
      words.push(clean);
      if (words.length >= opts.minWords) break;
    }
  }

  if (words.length < opts.minWords) {
    throw new ActivityValidationError(
      `Esperado ao menos ${opts.minWords} palavras válidas com o fonema /${opts.phoneme}/, encontrado ${words.length}`
    );
  }

  const { grid, placed } = buildWordSearchGrid(words, size);

  if (placed.length < opts.minWords) {
    throw new ActivityValidationError(
      `Apenas ${placed.length} de ${words.length} palavras couberam na grade ${size}x${size}`
    );
  }

  return { titulo, instrucoes, items: placed, grid };
}
