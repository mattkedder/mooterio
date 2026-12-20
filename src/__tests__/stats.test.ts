import { describe, expect, it } from '@jest/globals';
import { dailyBars, rideKcal, startOfWeek, thisAndLastWeek, totals, weeklyBars } from '../metrics/stats';

// Wednesday 2026-12-16 15:00 local time.
const NOW = new Date(2026, 11, 16, 15, 0).getTime();
const at = (y: number, m: number, d: number, h = 8) => new Date(y, m, d, h).getTime();
const ride = (startedAt: number, km: number, minutes: number, maxKmh = 30) => ({
  startedAt,
  distanceM: km * 1000,
  movingMs: minutes * 60_000,
  maxSpeedMps: maxKmh / 3.6,
});

describe('startOfWeek', () => {
  it('is Monday 00:00 local', () => {
    const d = new Date(startOfWeek(NOW));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getDay()]).toEqual([2026, 11, 14, 0, 1]);
  });
  it('treats Sunday as the end of the week', () => {
    expect(startOfWeek(at(2026, 11, 20, 23))).toBe(startOfWeek(NOW));
  });
});

describe('bars', () => {
  const rides = [ride(at(2026, 11, 14), 10, 30), ride(at(2026, 11, 16), 5, 15), ride(at(2026, 11, 16, 18), 7, 20), ride(at(2026, 11, 7), 20, 60)];

  it('sums distance per day of this week', () => {
    const bars = dailyBars(rides, NOW);
    expect(bars.map((b) => b.distanceM / 1000)).toEqual([10, 0, 12, 0, 0, 0, 0]);
    expect(bars.findIndex((b) => b.current)).toBe(2);
  });

  it('sums distance per week, oldest first', () => {
    const bars = weeklyBars(rides, NOW, 3);
    expect(bars.map((b) => b.distanceM / 1000)).toEqual([0, 20, 22]);
    expect(bars[2].current).toBe(true);
  });
});

describe('totals and calories', () => {
  it('uses MET by average speed', () => {
    // 20 km in 60 min = 20 km/h → MET 8 → 8 × 70 kg × 1 h
    expect(rideKcal(60 * 60_000, 20_000, 70)).toBeCloseTo(560);
    // leisure 10 km/h → MET 4
    expect(rideKcal(60 * 60_000, 10_000, 70)).toBeCloseTo(280);
    expect(rideKcal(0, 0, 70)).toBe(0);
  });

  it('adds up rides, longest and top speed; no kcal without weight', () => {
    const t = totals([ride(NOW, 10, 30, 35), ride(NOW, 25, 60, 42)], null);
    expect(t).toMatchObject({ rides: 2, distanceM: 35_000, movingMs: 90 * 60_000, longestM: 25_000, kcal: null });
    expect(t.maxSpeedMps * 3.6).toBeCloseTo(42);
  });

  it('splits this week and last week', () => {
    const { current, previous } = thisAndLastWeek([ride(at(2026, 11, 15), 12, 40), ride(at(2026, 11, 9), 30, 90)], NOW, 70);
    expect(current.distanceM).toBe(12_000);
    expect(previous.distanceM).toBe(30_000);
    expect(current.kcal).toBeGreaterThan(0);
  });
});
