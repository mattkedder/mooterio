import { createContext, useContext } from 'react';
import { Appearance } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { getLang, type Lang } from '../i18n';
import type { LangPref } from '../i18n/pref';

/** Design tokens (PLAN.md §4). Dark is the default; light is high-contrast for sunlight and dim screens. */
export const darkPalette = {
  bg: '#101418',
  surface: '#191E24',
  /** Logo green: text, icons and accents. */
  primary: '#94D206',
  onPrimary: '#101418',
  /** Solid fill for main buttons and bars, with its text colour. */
  fill: '#94D206',
  onFill: '#101418',
  /** Pale green wash (selected tab, chips) and the text on it. */
  soft: '#26331A',
  onSoft: '#C6F65A',
  text: '#FFFFFF',
  text2: '#B1B8BF',
  border: '#353C43',
  error: '#FF6B6B',
  onError: '#101418',
  warning: '#FFC857',
  /** Planned route line on maps (under the ride track). */
  route: '#5AB8FF',
  /** Ride track line on maps. */
  track: '#C6F65A',
};

export type Palette = typeof darkPalette;

export const lightPalette: Palette = {
  bg: '#F2F4F7',
  surface: '#FFFFFF',
  primary: '#3F7300',
  onPrimary: '#FFFFFF',
  fill: '#94D206',
  onFill: '#14200A',
  soft: '#E4F1C8',
  onSoft: '#27500A',
  text: '#0B0E11',
  text2: '#3F4851',
  border: '#C9D0D8',
  error: '#C62828',
  onError: '#FFFFFF',
  warning: '#A85F00',
  route: '#1565C0',
  track: '#E0007A',
};

export type ThemeName = 'dark' | 'light';
export type ThemePref = ThemeName | 'auto';

/**
 * The active colours. A live object: its values are swapped when the theme changes,
 * so read it during render (or inside `themed` style factories), never copy it at module load.
 */
export const colors: Palette = { ...darkPalette };

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
export const radius = { m: 12, l: 16 } as const;

// ---------- preference ----------

const PREF_KEY = 'theme';

export function getThemePref(): ThemePref {
  const v = Storage.getItemSync(PREF_KEY);
  return v === 'light' || v === 'auto' ? v : 'dark';
}

export function saveThemePref(p: ThemePref) {
  Storage.setItemSync(PREF_KEY, p);
}

export function resolveTheme(pref: ThemePref): ThemeName {
  if (pref !== 'auto') return pref;
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

let current: ThemeName = 'dark';
let version = 0;

/** Swaps the live palette. Returns the new version number (changes on every real switch). */
export function applyTheme(name: ThemeName): number {
  if (name !== current) {
    Object.assign(colors, name === 'light' ? lightPalette : darkPalette);
    current = name;
    version++;
  }
  return version;
}

// Apply the saved theme before any screen renders.
applyTheme(resolveTheme(getThemePref()));

// ---------- React ----------

export type ThemeState = {
  name: ThemeName;
  version: number;
  pref: ThemePref;
  setPref: (p: ThemePref) => void;
  /** The language travels with the theme: every screen already follows this context, so texts switch at once. */
  lang: Lang;
  langPref: LangPref;
  setLangPref: (p: LangPref) => void;
};

export const ThemeContext = createContext<ThemeState>({
  name: current,
  version,
  pref: getThemePref(),
  setPref: () => {},
  lang: getLang(),
  langPref: 'auto',
  setLangPref: () => {},
});

export function useTheme(): ThemeState {
  return useContext(ThemeContext);
}

/**
 * Styles that follow the theme: `const useS = themed(() => StyleSheet.create({...colors.x...}))`,
 * then `const s = useS()` inside the component. Rebuilt once per theme switch.
 */
export function themed<T>(factory: () => T): () => T {
  let cache: { v: number; value: T } | null = null;
  return function useThemedStyles() {
    const { version: v } = useContext(ThemeContext);
    if (!cache || cache.v !== v) cache = { v, value: factory() };
    return cache.value;
  };
}
