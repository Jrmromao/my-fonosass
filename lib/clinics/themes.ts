/**
 * Curated themes of the clinic page (docs/specs/clinica-site, D1). Closed
 * list: the clinic picks one, never a free color, font or CSS. Safe for
 * client code. Every pair is checked for WCAG AA in themes.test.ts; a new
 * theme only goes in with that test.
 */

export const CLINIC_THEMES = [
  'PADRAO',
  'OCEANO',
  'ESMERALDA',
  'AMETISTA',
  'TERRA',
  'GRAFITE',
] as const;

export type ClinicThemeId = (typeof CLINIC_THEMES)[number];

export interface ClinicThemeTokens {
  label: string;
  /** Buttons, links and section accents; white text on it. */
  primary: string;
  primaryHover: string;
  onPrimary: string;
  /** Light background of the header band and chips. */
  soft: string;
  /** Text on the soft background. */
  onSoft: string;
  /** Focus ring. */
  ring: string;
}

export const THEMES: Record<ClinicThemeId, ClinicThemeTokens> = {
  // The current look: coral-700/800 and the sun band of the site.
  PADRAO: {
    label: 'Padrão',
    primary: '#d23732',
    primaryHover: '#aa302c',
    onPrimary: '#ffffff',
    soft: '#e7cea6', // sun-300, the current header band
    onSoft: '#2e1065',
    ring: '#d23732',
  },
  OCEANO: {
    label: 'Oceano',
    primary: '#0369a1',
    primaryHover: '#075985',
    onPrimary: '#ffffff',
    soft: '#e0f2fe',
    onSoft: '#0c4a6e',
    ring: '#0369a1',
  },
  ESMERALDA: {
    label: 'Esmeralda',
    primary: '#047857',
    primaryHover: '#065f46',
    onPrimary: '#ffffff',
    soft: '#d1fae5',
    onSoft: '#064e3b',
    ring: '#047857',
  },
  AMETISTA: {
    label: 'Ametista',
    primary: '#6d28d9',
    primaryHover: '#5b21b6',
    onPrimary: '#ffffff',
    soft: '#ede9fe',
    onSoft: '#3b0764',
    ring: '#6d28d9',
  },
  TERRA: {
    label: 'Terra',
    primary: '#9a3412',
    primaryHover: '#7c2d12',
    onPrimary: '#ffffff',
    soft: '#ffedd5',
    onSoft: '#431407',
    ring: '#9a3412',
  },
  GRAFITE: {
    label: 'Grafite',
    primary: '#334155',
    primaryHover: '#1e293b',
    onPrimary: '#ffffff',
    soft: '#e2e8f0',
    onSoft: '#0f172a',
    ring: '#334155',
  },
};

export function isClinicTheme(value: unknown): value is ClinicThemeId {
  return (
    typeof value === 'string' &&
    (CLINIC_THEMES as readonly string[]).includes(value)
  );
}

export function themeOf(value: unknown): ClinicThemeTokens {
  return THEMES[isClinicTheme(value) ? value : 'PADRAO'];
}

/** CSS variables consumed by the clinic page (style attribute of the wrapper). */
export function themeStyle(value: unknown): Record<string, string> {
  const t = themeOf(value);
  return {
    '--clinic-primary': t.primary,
    '--clinic-primary-hover': t.primaryHover,
    '--clinic-on-primary': t.onPrimary,
    '--clinic-soft': t.soft,
    '--clinic-on-soft': t.onSoft,
    '--clinic-ring': t.ring,
  };
}

/** WCAG 2.x contrast ratio of two #rrggbb colors. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b2] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
