import {
  CLINIC_THEMES,
  contrastRatio,
  isClinicTheme,
  themeOf,
  themeStyle,
  THEMES,
} from '@/lib/clinics/themes';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('clinic themes (docs/specs/clinica-site, R1, R5)', () => {
  it('should match the ClinicTheme enum of the database exactly', () => {
    const schema = readFileSync(
      join(process.cwd(), 'prisma/schema.prisma'),
      'utf8'
    );
    const block = schema.match(/enum ClinicTheme \{([^}]*)\}/)?.[1] ?? '';
    const values = block.split(/\s+/).filter(Boolean);
    expect(values).toEqual([...CLINIC_THEMES]);
    expect(Object.keys(THEMES)).toEqual([...CLINIC_THEMES]);
  });

  it('should compute WCAG contrast correctly', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });

  it.each(CLINIC_THEMES)('should keep %s at WCAG AA', (id) => {
    const t = THEMES[id];
    // Text on buttons, in both states.
    expect(contrastRatio(t.onPrimary, t.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.onPrimary, t.primaryHover)).toBeGreaterThanOrEqual(
      4.5
    );
    // Primary used as text (section titles, outlined button) on white.
    expect(contrastRatio(t.primary, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    // Text on the soft band and chips.
    expect(contrastRatio(t.onSoft, t.soft)).toBeGreaterThanOrEqual(4.5);
    // Focus ring against the white page (non-text: 3:1).
    expect(contrastRatio(t.ring, '#ffffff')).toBeGreaterThanOrEqual(3);
    expect(t.label).toMatch(/^[A-ZÀ-Ú][a-zà-ú]+$/);
  });

  it('should fall back to PADRAO for anything unknown, and never emit free CSS', () => {
    expect(isClinicTheme('OCEANO')).toBe(true);
    expect(isClinicTheme('red; background:url(x)')).toBe(false);
    expect(themeOf('nope')).toBe(THEMES.PADRAO);
    const style = themeStyle('</style><script>');
    expect(style['--clinic-primary']).toBe(THEMES.PADRAO.primary);
    for (const value of Object.values(style)) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
