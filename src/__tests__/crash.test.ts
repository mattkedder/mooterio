import { describe, expect, test } from '@jest/globals';
import { findCrash, mapToBlame, reportText, type Exit } from '../report/crash';
import { parseTombstone } from '../report/tombstone';

const NOW = Date.UTC(2026, 11, 27, 6, 0, 0);
const exit = (reason: number, at = NOW - 60_000): Exit => ({ at, reason, status: 0, description: null });

/* Minimal protobuf writer. */
const enc = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const vint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) | 128, ...vint(Math.floor(n / 128))]);
const num = (no: number, v: number) => [...vint(no * 8), ...vint(v)];
const msg = (no: number, b: number[]) => [...vint(no * 8 + 2), ...vint(b.length), ...b];
const thread = (id: number, name: string, frames: [string, string][]) =>
  msg(16, [
    ...num(1, id),
    ...msg(2, [
      ...num(1, id),
      ...msg(2, enc(name)),
      ...msg(3, [...msg(1, enc('x0')), ...num(2, 2 ** 40)]),
      ...frames.flatMap(([file, fn]) => msg(4, [...num(1, 4096), ...msg(4, enc(fn)), ...msg(6, enc(file))])),
    ]),
  ]);
const TOMBSTONE = [
  ...msg(2, enc('POCO/citrus')), ...num(5, 1000), ...num(6, 1022),
  ...msg(10, [...num(1, 11), ...msg(2, enc('SIGSEGV')), ...num(3, 1), ...msg(4, enc('SEGV_MAPERR'))]),
  ...msg(14, enc('boom')),
  ...thread(1000, 'main', [['/system/lib64/libc.so', '__epoll_pwait']]),
  ...thread(1022, 'GLThread 42', [['/vendor/lib64/egl/libGLESv2_adreno.so', 'draw'], ['/data/app/x/lib/arm64/libmaplibre.so', '']]),
];

describe('native crash record', () => {
  test('finds the signal and the crashing thread', () => {
    expect(parseTombstone(Uint8Array.from(TOMBSTONE))).toEqual({
      signal: 'SIGSEGV SEGV_MAPERR', abort: 'boom', thread: 'GLThread 42',
      frames: ['libGLESv2_adreno.so · draw', 'libmaplibre.so'],
    });
  });
  test('survives cut-off or unreadable records', () => {
    for (let n = 0; n < TOMBSTONE.length; n++) expect(() => parseTombstone(Uint8Array.from(TOMBSTONE.slice(0, n)))).not.toThrow();
    expect(parseTombstone(Uint8Array.from([]))).toBeNull();
  });
});

describe('last crash', () => {
  test('ignores normal closing, old and already seen crashes', () => {
    expect(findCrash([exit(10), exit(16), exit(3)], null, 0, NOW)).toBeNull();
    expect(findCrash([exit(5, NOW - 8 * 86_400_000)], null, 0, NOW)).toBeNull();
    expect(findCrash([exit(5)], null, NOW - 60_000, NOW)).toBeNull();
  });
  test('finds a crash behind an app update', () => {
    expect(findCrash([exit(16, NOW - 1000), exit(5)], null, 0, NOW)?.kind).toBe('native');
  });
  test('uses the app\'s own error log, once, with or without Android\'s entry', () => {
    const at = NOW - 60_500;
    const log = `${at}\njava.lang.IllegalStateException: no\n at x`;
    expect(findCrash([], log, 0, NOW)).toEqual({ at, kind: 'error', detail: 'java.lang.IllegalStateException: no\n at x' });
    const both = findCrash([exit(4)], log, 0, NOW)!;
    expect(both.detail).toContain('IllegalState');
    expect(findCrash([exit(4)], log, both.at, NOW)).toBeNull();
  });
});

describe('blaming the map', () => {
  const opening = { at: NOW - 62_000, settled: false };
  const running = { at: NOW - 600_000, settled: true };
  const crash = (kind: 'error' | 'native', detail = '') => ({ at: NOW - 60_000, kind, detail });
  const native = parseTombstone(Uint8Array.from(TOMBSTONE));
  test('when the crash is in map or graphics code', () => {
    expect(mapToBlame(null, crash('native'), native, [])).toBe(true);
    expect(mapToBlame(null, crash('error', 'at org.maplibre.android.X'), null, [])).toBe(true);
  });
  test('when it crashed while a map was opening, or natively with one on screen', () => {
    expect(mapToBlame(opening, crash('error'), null, [exit(4)])).toBe(true);
    expect(mapToBlame(running, crash('native'), null, [exit(5)])).toBe(true);
    expect(mapToBlame(running, crash('error', 'TypeError'), null, [exit(4)])).toBe(false);
  });
  test('on Android 10 and older, when the app vanished while a map was opening', () => {
    expect(mapToBlame(opening, null, null, [])).toBe(true);
    expect(mapToBlame(running, null, null, [])).toBe(false);
  });
  test('not when the user closed the app, or nothing happened', () => {
    expect(mapToBlame(opening, null, null, [exit(10)])).toBe(false);
    expect(mapToBlame(null, null, null, [])).toBe(false);
    expect(mapToBlame(null, crash('error', 'TypeError'), null, [])).toBe(false);
  });
});

test('the report names the phone and the crash', () => {
  const t = reportText({ brand: 'Xiaomi', model: 'M2010J19CG', android: '11 (API 30)', app: '1.5.1' },
    { at: NOW, kind: 'native', detail: '' }, parseTombstone(Uint8Array.from(TOMBSTONE)), [exit(5)], true);
  expect(t).toContain('Phone: Xiaomi M2010J19CG');
  expect(t).toContain('#0 libGLESv2_adreno.so · draw');
  expect(t).toContain('Map: off');
  expect(t).toContain(': native crash');
});
