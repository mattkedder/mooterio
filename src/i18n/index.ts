/**
 * The app's texts in English or Indonesian. English is written in the code, Indonesian is in id.ts.
 * No storage or phone code here (see pref.ts), so everything that has text can be tested.
 */
import { ID } from './id';

export type Lang = 'en' | 'id';
export type TextKey = keyof typeof ID;
type Values = Record<string, string | number | null>;

let lang: Lang = 'en';
/** The phone's own locale, for English dates the way the phone writes them. */
let phoneLocale = '';

export const getLang = () => lang;

/** Switches the texts. Screens follow because the language is part of the theme context (see _layout). */
export function applyLang(next: Lang, phone = phoneLocale): Lang {
  lang = next;
  phoneLocale = phone;
  return lang;
}

/** Indonesian for phones set to Indonesian, or to Javanese or Sundanese; English for all others. */
export function langOf(locale: string): Lang {
  // Android's older code for Indonesian is "in".
  return ['id', 'in', 'jv', 'jw', 'su'].includes(locale.toLowerCase().split(/[-_]/)[0]) ? 'id' : 'en';
}

const fill = (text: string, values?: Values) =>
  values ? text.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k] ?? '') : all)) : text;

/** A text in the current language. Call it while rendering, not when a file loads: the language can change. */
export function t(text: TextKey, values?: Values): string {
  return fill(lang === 'id' ? ID[text] : text, values);
}

/** Like t, for names from lists and saved data. A text without a translation stays as it is. */
export function tr(text: string): string {
  return lang === 'id' && Object.hasOwn(ID, text) ? ID[text as TextKey] : text;
}

/** The same text in every language. */
export function allLanguages(text: () => string): string[] {
  const now = lang;
  try {
    return (['en', 'id'] as const).map((l) => {
      lang = l;
      return text();
    });
  } finally {
    lang = now;
  }
}

/** Locale for dates. */
export function dateLocale(): string {
  if (lang === 'id') return 'id-ID';
  return /^en/i.test(phoneLocale) ? phoneLocale : 'en-GB';
}
