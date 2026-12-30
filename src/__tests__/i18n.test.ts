import { afterEach, describe, expect, it } from '@jest/globals';
import { BADGES, JOURNEY, levelMin, levelOf, TIERS } from '../explore/engine';
import { applyLang, dateLocale, langOf, t, tr, allLanguages } from '../i18n';
import { ID } from '../i18n/id';
import { RECORD_LABEL } from '../metrics/progress';
import { bmiLabel, riderLabel } from '../plan/body';
import { makePlan, QUESTIONS } from '../plan/plan';
import { TURN_LABEL } from '../route/route';
import { shortDate, sinceText } from '../ui/format';

afterEach(() => void applyLang('en', ''));

const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('language', () => {
  it('follows the phone: Indonesian for Indonesian phones, English for others', () => {
    for (const l of ['id-ID', 'in_ID', 'id', 'jv-ID', 'su-Latn-ID']) expect(langOf(l)).toBe('id');
    for (const l of ['en-US', 'en-ID', 'ms-MY', 'it-IT', '']) expect(langOf(l)).toBe('en');
  });

  it('fills in values and switches at once', () => {
    expect(t('{n} rides', { n: 3 })).toBe('3 rides');
    applyLang('id');
    expect(t('{n} rides', { n: 3 })).toBe('3 gowes');
    expect(tr('Rute Rumpin')).toBe('Rute Rumpin');
    expect(tr('constructor')).toBe('constructor');
  });

  it('gives a text in both languages without changing the current one', () => {
    applyLang('id');
    expect(allLanguages(() => t('Morning ride'))).toEqual(['Morning ride', 'Gowes pagi']);
    expect(t('Morning ride')).toBe('Gowes pagi');
  });

  it('keeps every {value} in the translation', () => {
    for (const [en, id] of Object.entries(ID)) {
      expect(id.trim()).not.toBe('');
      expect([en, holes(id)]).toEqual([en, holes(en)]);
    }
  });

  it('writes dates in the language', () => {
    const at = new Date(2026, 7, 21, 14, 5).getTime();
    applyLang('id');
    expect(dateLocale()).toBe('id-ID');
    expect(shortDate(at)).toMatch(/^21 Agu/);
    expect(sinceText(at, at)).toBe('pukul 14:05');
    applyLang('en', 'id-ID');
    expect(shortDate(at)).toBe('21 Aug');
  });

  it('has every name that comes from a list', () => {
    const places = JOURNEY.map((j) => j.name).filter((n) => /[a-z] /.test(n));
    const levels = Array.from({ length: 31 }, (_, i) => levelOf(levelMin(i + 1)).name);
    const badges = BADGES.flatMap((b) => [b.name, b.unit]).filter((x) => x !== 'km');
    const questions = QUESTIONS.flatMap((q) => [q.title, ...q.options('metric'), ...q.options('imperial')]);
    const titles = [0, 1, 2, 3].flatMap((aim) =>
      [0, 1, 2, 3].flatMap((distance) =>
        [0, 1, 2, 3].flatMap((days) =>
          (['easier', 'harder'] as const).map((e) => makePlan({ now: 3, distance, days, aim }, 0, { effort: e }).title)
        )
      )
    );
    const labels = [10, 20, 27, 35].map(bmiLabel).concat([0, 20, 50, 70, 90].map(riderLabel));
    const all = [...places, ...levels, ...badges, ...questions, ...titles, ...labels, ...TIERS, ...Object.values(RECORD_LABEL), ...Object.values(TURN_LABEL)];
    expect(all.filter((x) => !Object.hasOwn(ID, x))).toEqual([]);
  });
});
