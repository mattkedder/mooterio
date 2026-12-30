/** Which language to use: chosen in Settings, or the phone's own (the default). */
import Storage from 'expo-sqlite/kv-store';
import { applyLang, langOf, type Lang } from './index';

export type LangPref = Lang | 'auto';

const KEY = 'language';

export function getLangPref(): LangPref {
  const v = Storage.getItemSync(KEY);
  return v === 'id' || v === 'en' ? v : 'auto';
}

export function saveLangPref(p: LangPref) {
  if (p === 'auto') Storage.removeItemSync(KEY);
  else Storage.setItemSync(KEY, p);
}

/** The phone's language and region, like "id-ID". */
export function phoneLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return 'en';
  }
}

export function applyLangPref(pref: LangPref, phone: string): Lang {
  return applyLang(pref === 'auto' ? langOf(phone) : pref, phone);
}

// Before any screen renders.
applyLangPref(getLangPref(), phoneLocale());
