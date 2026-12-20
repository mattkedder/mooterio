import { describe, expect, it } from '@jest/globals';
import type { Fix } from '../domain/types';
import { averageSpeedMps, breakSegment, initialMetrics, METRICS_CONFIG, step, type MetricsState } from '../metrics/engine';

const M_PER_DEG_LAT = (6_371_000 * Math.PI) / 180;
const T0 = Date.UTC(2026, 11, 19, 8, 0, 0);

/** Straight track due north, one fix per second at a constant speed. */
function track(opts: { seconds: number; speedMps: number; startTs?: number; startLat?: number; reportSpeed?: boolean }): Fix[] {
  const { seconds, speedMps, startTs = T0, startLat = -6.2, reportSpeed = true } = opts;
  return Array.from({ length: seconds + 1 }, (_, i) => ({
    ts: startTs + i * 1000,
    lat: startLat + (i * speedMps) / M_PER_DEG_LAT,
    lon: 106.8,
    accuracy: 5,
    speed: reportSpeed ? speedMps : null,
    altitude: 10,
  }));
}

function run(fixes: Fix[], state: MetricsState = initialMetrics()) {
  let s = state;
  const results = fixes.map((f) => {
    const r = step(s, f);
    s = r.state;
    return r.result;
  });
  return { state: s, results };
}

describe('metrics engine', () => {
  it('measures distance, moving time and speeds on a steady ride', () => {
    // 10 minutes at 25 km/h.
    const v = 25 / 3.6;
    const { state } = run(track({ seconds: 600, speedMps: v }));
    expect(state.distanceM).toBeCloseTo(600 * v, -1); // within ~5 m of 4166.7 m
    expect(state.movingMs).toBe(600_000);
    expect(averageSpeedMps(state)!).toBeCloseTo(v, 2);
    expect(state.maxSpeedMps).toBeCloseTo(v, 5);
    expect(state.currentSpeedMps).toBeCloseTo(v, 5);
  });

  it('derives speed from positions when the GPS reports none', () => {
    const v = 20 / 3.6;
    const { state } = run(track({ seconds: 120, speedMps: v, reportSpeed: false }));
    expect(state.currentSpeedMps!).toBeCloseTo(v, 1);
    expect(state.distanceM).toBeCloseTo(120 * v, -1);
  });

  it('does not count distance or moving time while standing still with GPS drift', () => {
    const still: Fix[] = Array.from({ length: 120 }, (_, i) => ({
      ts: T0 + i * 1000,
      lat: -6.2 + (i % 2 ? 0.000005 : 0), // ~0.5 m jitter
      lon: 106.8,
      accuracy: 8,
      speed: 0.1,
      altitude: 10,
    }));
    const { state } = run(still);
    expect(state.distanceM).toBe(0);
    expect(state.movingMs).toBe(0);
  });

  it('rejects inaccurate fixes', () => {
    const fixes = track({ seconds: 10, speedMps: 5 });
    fixes[5] = { ...fixes[5], accuracy: METRICS_CONFIG.maxAccuracyM + 1 };
    fixes[6] = { ...fixes[6], accuracy: null };
    const { results, state } = run(fixes);
    expect(results[5]).toEqual({ accepted: false, reason: 'accuracy' });
    expect(results[6]).toEqual({ accepted: false, reason: 'accuracy' });
    expect(state.lastAccuracyM).toBe(5);
    expect(state.distanceM).toBeCloseTo(50, 0);
  });

  it('rejects duplicate and out-of-order timestamps', () => {
    const fixes = track({ seconds: 5, speedMps: 5 });
    const { results } = run([...fixes.slice(0, 3), fixes[2], fixes[1], ...fixes.slice(3)]);
    expect(results[3]).toEqual({ accepted: false, reason: 'non-monotonic' });
    expect(results[4]).toEqual({ accepted: false, reason: 'non-monotonic' });
  });

  it('rejects a position spike and keeps it out of distance and max speed', () => {
    const v = 6;
    const fixes = track({ seconds: 60, speedMps: v });
    fixes[30] = { ...fixes[30], lat: fixes[30].lat + 0.01, speed: 300 }; // ~1.1 km jump
    const { results, state } = run(fixes);
    expect(results[30]).toEqual({ accepted: false, reason: 'spike' });
    expect(state.distanceM).toBeCloseTo(60 * v, -1);
    expect(state.maxSpeedMps).toBeCloseTo(v, 5);
  });

  it('ignores a single bad speed reading for max speed', () => {
    const v = 6;
    const fixes = track({ seconds: 60, speedMps: v });
    fixes[30] = { ...fixes[30], speed: 25 }; // GPS speed glitch, position fine
    const { state } = run(fixes);
    expect(state.maxSpeedMps).toBeCloseTo(v, 5);
  });

  it('starts a new segment after a long GPS gap without counting the gap', () => {
    const v = 5;
    const a = track({ seconds: 60, speedMps: v });
    const b = track({ seconds: 60, speedMps: v, startTs: a[a.length - 1].ts + 120_000, startLat: 0 });
    const { results, state } = run([...a, ...b]);
    expect(results[a.length]).toEqual({ accepted: true, startsSegment: true, gap: true });
    expect(state.gapCount).toBe(1);
    expect(state.movingMs).toBe(120_000);
    expect(state.distanceM).toBeCloseTo(120 * v, -1); // no 670 km jump to lat 0
  });

  it('counts nothing across a manual pause', () => {
    const v = 5;
    const a = track({ seconds: 30, speedMps: v });
    const b = track({ seconds: 30, speedMps: v, startTs: a[a.length - 1].ts + 10_000, startLat: -6.1 });
    const first = run(a);
    const { state, results } = run(b, breakSegment(first.state));
    expect(results[0]).toEqual({ accepted: true, startsSegment: true, gap: false });
    expect(state.gapCount).toBe(0);
    expect(state.movingMs).toBe(60_000);
    expect(state.distanceM).toBeCloseTo(60 * v, -1);
  });

  it('survives a JSON round trip between batches', () => {
    const fixes = track({ seconds: 100, speedMps: 7 });
    const whole = run(fixes).state;
    let s = initialMetrics();
    for (let i = 0; i < fixes.length; i += 10) {
      s = JSON.parse(JSON.stringify(run(fixes.slice(i, i + 10), s).state));
    }
    expect(s).toEqual(whole);
  });
});
