import { KIT_LIMITS } from '@/lib/kits/limits';
import type { KitActivityRef } from '@/lib/kits/service';

export interface EditableKit {
  id: string | null;
  title: string;
  tip: string;
  ageRange: string | null;
  published: boolean;
  slug?: string;
  activities: KitActivityRef[];
}

export const NEW_KIT: EditableKit = {
  id: null,
  title: '',
  tip: '',
  ageRange: null,
  published: false,
  activities: [],
};

export const KITS_PATH = '/painel/administracao/kits';

export const KIT_LIST_PATH = '/painel/administracao?tab=kits';

export const FIELDS = {
  title: { label: 'Título', hint: 'Ex.: Primeiras sessões de /s/' },
  tip: {
    label: 'Como eu uso',
    hint: 'Objetivo, para quem serve e como conduzir na sessão.',
  },
  ageRange: { label: 'Idade', hint: 'Ex.: 4 a 6 anos (opcional)' },
} as const;

export type Field = keyof typeof FIELDS;

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
export const PRIMARY = `inline-flex h-10 items-center justify-center rounded-md bg-coral-700 px-4 text-sm font-semibold text-white hover:bg-coral-800 disabled:opacity-60 ${focusRing}`;
export const SECONDARY = `inline-flex h-10 items-center justify-center rounded-md border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${focusRing}`;
export const INPUT =
  'w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 focus:border-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100';

/** "5 de 600 caracteres. Mínimo: 10." under the field. */
export function lengthNote(field: Field, value: string): string {
  if (field === 'ageRange') {
    return `${value.length} de ${KIT_LIMITS.ageRange} caracteres.`;
  }
  const { min, max } = KIT_LIMITS[field];
  return `${value.length} de ${max} caracteres. Mínimo: ${min}.`;
}

/** What the server would refuse, said before saving. */
export function fieldProblem(field: Field, value: string): string | null {
  const length = value.trim().length;
  if (field === 'title' && length < KIT_LIMITS.title.min) {
    return 'Informe o título do kit.';
  }
  if (field === 'tip' && length < KIT_LIMITS.tip.min) {
    return `Conte um pouco mais: pelo menos ${KIT_LIMITS.tip.min} caracteres.`;
  }
  return null;
}

export const toBody = (kit: EditableKit, published: boolean) => ({
  title: kit.title,
  tip: kit.tip,
  ageRange: kit.ageRange ?? '',
  activityIds: kit.activities.map((a) => a.id),
  published,
});
