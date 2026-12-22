import { describe, expect, it } from '@jest/globals';
import type { Fix } from '../domain/types';
import { buildFit, fitCrc, type FitSegment, type FitTotals } from '../fit/build';
import { rideFileName } from '../gpx/build';
import { breakSegment, initialMetrics, step } from '../metrics/engine';

const T0 = Date.UTC(2026, 11, 19, 1, 0, 0);
const FIT_EPOCH = Date.UTC(1989, 11, 31);
/** `n` seconds north at 5 m/s, one fix per second. */
const track = (from: number, n: number, startM: number, altitude: number | null = 40): Fix[] =>
  Array.from({ length: n }, (_, i) => ({
    ts: from + i * 1000, lat: -6.3 + (startM + i * 5) / 111_195, lon: 106.6, accuracy: 5, speed: 5, altitude,
  }));

/** Tiny reader for the files we write: message number → rows of {field number: raw value}. */
function read(f: Uint8Array) {
  const v = new DataView(f.buffer, f.byteOffset);
  const defs: Record<number, { global: number; fields: [number, number, number][] }> = {};
  const rows: { global: number; f: Record<number, number> }[] = [];
  let i = 14;
  while (i < f.length - 2) {
    const h = f[i++];
    if (h & 0x40) {
      const n = f[i + 4];
      defs[h & 15] = { global: v.getUint16(i + 2, true), fields: Array.from({ length: n }, (_, k) => [f[i + 5 + k * 3], f[i + 6 + k * 3], f[i + 7 + k * 3]]) };
      i += 5 + n * 3;
    } else {
      const d = defs[h];
      const row: Record<number, number> = {};
      for (const [num, size, type] of d.fields) {
        row[num] = size === 1 ? f[i] : size === 2 ? v.getUint16(i, true) : type === 0x85 ? v.getInt32(i, true) : v.getUint32(i, true);
        i += size;
      }
      rows.push({ global: d.global, f: row });
    }
  }
  return (global: number) => rows.filter((r) => r.global === global).map((r) => r.f);
}
const sec = (fitS: number) => fitS - (T0 - FIT_EPOCH) / 1000;

const MIN = 60_000;
// 2 min riding, 5 min pause, 1 min riding, 1 min without GPS, 1 min riding.
const segments: FitSegment[] = [
  { startedAt: T0, endedAt: T0 + 2 * MIN, endReason: 'PAUSE', points: track(T0, 120, 0) },
  { startedAt: T0 + 7 * MIN, endedAt: T0 + 9 * MIN, endReason: 'GPS_GAP', points: track(T0 + 7 * MIN, 60, 600) },
  { startedAt: T0 + 9 * MIN, endedAt: T0 + 10 * MIN, endReason: 'FINISH', points: track(T0 + 9 * MIN, 60, 1200, null) },
];
let m = initialMetrics();
for (const s of segments) {
  m = breakSegment(m);
  for (const p of s.points) m = step(m, p).state;
}
const totals: FitTotals = {
  distanceM: m.distanceM, movingMs: m.movingMs, avgSpeedMps: 5, maxSpeedMps: 5.4, climbM: 12.4, descentM: 3, kcal: null,
};

describe('FIT export', () => {
  const file = buildFit(T0, T0 + 10 * MIN, segments, totals);
  const msg = read(file);

  it('has a valid header and checksums', () => {
    expect(String.fromCharCode(...file.slice(8, 12))).toBe('.FIT');
    expect(new DataView(file.buffer).getUint32(4, true)).toBe(file.length - 16);
    expect(fitCrc(file)).toBe(0); // a file including its own checksum
  });

  it('writes pauses, but not GPS gaps, as timer stop/start', () => {
    expect(msg(21).map((e) => [sec(e[253]), e[1]])).toEqual([[0, 0], [120, 4], [420, 0], [600, 4]]);
    const [s] = msg(18);
    expect(s[7]).toBe(600_000); // elapsed
    expect(s[8]).toBe(300_000); // timer
  });

  it('keeps position, height and the distance the app counted', () => {
    const r = msg(20);
    expect(r).toHaveLength(240);
    expect((r[0][0] * 180) / 2 ** 31).toBeCloseTo(-6.3, 6);
    expect((r[0][1] * 180) / 2 ** 31).toBeCloseTo(106.6, 6);
    expect(r[0][2] / 5 - 500).toBe(40);
    expect(r[239][2]).toBe(0xffff); // no height
    expect(r[239][5]).toBe(Math.round(m.distanceM * 100));
    expect(msg(18)[0][9]).toBe(r[239][5]);
    expect(r[180][5]).toBe(r[179][5]); // nothing counted across the GPS gap
  });

  it('writes totals, and leaves unknown ones empty', () => {
    const [s] = msg(18);
    expect([s[5], s[15], s[22], s[23], s[11]]).toEqual([2, 5400, 12, 3, 0xffff]);
  });

  it('never goes back in time and drops fixes within the same second', () => {
    const pts = track(T0, 10, 0);
    const f = read(buildFit(T0, T0 + 10_000, [{ startedAt: T0, endedAt: T0 + 10_000, endReason: 'FINISH', points: [...pts, { ...pts[9], ts: pts[9].ts + 400 }, pts[3]] }], totals));
    expect(f(20).map((r) => sec(r[253]))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('does not count the wait when a paused ride is finished later', () => {
    const f = read(buildFit(T0, T0 + 60 * MIN, [segments[0]], totals));
    expect(f(21).map((e) => sec(e[253]))).toEqual([0, 120]);
    expect(f(18)[0][8]).toBe(120_000);
    expect(f(18)[0][7]).toBe(3_600_000);
  });

  it('names the file .fit', () => {
    expect(rideFileName('Morning ride!', T0, 'fit')).toMatch(/^mooterio-\d{8}-\d{4}-morning-ride\.fit$/);
  });
});
