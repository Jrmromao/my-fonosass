'use client';

/**
 * Light / dark / system theme for the signed-in dashboard only.
 *
 * Why not next-themes: it injects an inline <script> to set the class before
 * first paint, and the dashboard's nonce CSP (lib/security/csp.ts) blocks
 * inline scripts the static root layout renders. This provider runs from the
 * bundle instead. Trade-off: a user on dark sees the light theme for a moment
 * on a full page load (client-side navigation inside the dashboard does not
 * flash, the provider stays mounted).
 *
 * The `.dark` class goes on <html> so Radix portals (dialogs, menus) inherit
 * it, and is removed when the provider unmounts so public pages reached by
 * client-side navigation stay light. Printing always uses the light theme.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { z } from 'zod';

const themePreferenceSchema = z.enum(['light', 'dark', 'system']);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'almanaque:dashboard-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const DEFAULT_PREFERENCE: ThemePreference = 'light';

function readStoredPreference(): ThemePreference {
  try {
    const parsed = themePreferenceSchema.safeParse(
      window.localStorage.getItem(STORAGE_KEY)
    );
    return parsed.success ? parsed.data : DEFAULT_PREFERENCE;
  } catch {
    // Storage can be blocked (privacy settings); fall back to the default.
    return DEFAULT_PREFERENCE;
  }
}

function storePreference(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
}

function applyTheme(theme: ResolvedTheme): void {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

function clearTheme(): void {
  const root = document.documentElement;
  root.classList.remove('dark');
  root.style.removeProperty('color-scheme');
}

interface DashboardThemeContextValue {
  /** What the user picked. */
  preference: ThemePreference;
  /** What is on screen ("system" resolved against the OS setting). */
  resolvedTheme: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
}

const DashboardThemeContext = createContext<DashboardThemeContextValue | null>(
  null
);

export function DashboardThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server and first client render are light (the default), so hydration
  // matches; the stored choice is applied right after mount.
  const [preference, setPreferenceState] =
    useState<ThemePreference>(DEFAULT_PREFERENCE);
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);

  useEffect(() => {
    setPreferenceState(readStoredPreference());

    const media = window.matchMedia(DARK_QUERY);
    setSystemPrefersDark(media.matches);
    const onChange = (event: MediaQueryListEvent) =>
      setSystemPrefersDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    preference === 'system'
      ? systemPrefersDark
        ? 'dark'
        : 'light'
      : preference;

  useEffect(() => {
    applyTheme(resolvedTheme);

    // Activity sheets are printed from the dashboard: always print light.
    const beforePrint = () => applyTheme('light');
    const afterPrint = () => applyTheme(resolvedTheme);
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    return () => {
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
    };
  }, [resolvedTheme]);

  // Leaving the dashboard: public pages are light-only.
  useEffect(() => clearTheme, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    storePreference(next);
  }, []);

  const value = useMemo(
    () => ({ preference, resolvedTheme, setPreference }),
    [preference, resolvedTheme, setPreference]
  );

  return (
    <DashboardThemeContext.Provider value={value}>
      {children}
    </DashboardThemeContext.Provider>
  );
}

export function useDashboardTheme(): DashboardThemeContextValue {
  const context = useContext(DashboardThemeContext);
  if (!context) {
    throw new Error(
      'useDashboardTheme must be used inside <DashboardThemeProvider>'
    );
  }
  return context;
}
