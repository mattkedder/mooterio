import { describe, expect, it } from '@jest/globals';
import { consistency, goalProgress, records, type RideNumbers } from '../metrics/progress';
import { startOfWeek } from '../metrics/stats';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 20, 12).getTime(); // a Sunday
const MON = startOfWeek(NOW);
const r = (at: number, distanceM = 5000) => ({ startedAt: at, distanceM });

describe('consistency', () => {
  it('counts weeks in a row, ignoring short test rides', () => {
    const rides = [r(MON + DAY), r(MON - 6 * DAY), r(MON - 13 * DAY), r(MON - 20 * DAY, 200)];
    expect(consistency(rides, NOW)).toMatchObject({ streak: 3, bestStreak: 3, activeWeeks: 3 });
  });
  it('keeps the streak alive before this week is ridden', () => {
    expect(consistency([r(MON - 6 * DAY), r(MON - 13 * DAY)], NOW).streak).toBe(2);
  });
  it('breaks on a missed week but remembers the best', () => {
    const rides = [r(MON + DAY), r(MON - 13 * DAY), r(MON - 20 * DAY), r(MON - 27 * DAY)];
    expect(consistency(rides, NOW)).toMatchObject({ streak: 1, bestStreak: 3 });
  });
});

describe('records', () => {
  const ride = (id: number, at: number, distanceM: number, climbM: number | null = null): RideNumbers => ({
    id,
    startedAt: at,
    distanceM,
    movingMs: distanceM * 200,
    climbM,
    maxSpeedMps: 5,
  });
  it('treats the first ride as the baseline', () => {
    const { best, broken } = records([ride(1, 0, 10_000)]);
    expect(best.distance?.rideId).toBe(1);
    expect(broken[1]).toBeUndefined();
  });
  it('flags rides that beat an earlier best', () => {
    const { best, broken } = records([ride(1, 0, 10_000, 50), ride(2, DAY, 20_000, 30), ride(3, 2 * DAY, 15_000, 80)]);
    expect(broken[2]).toEqual(['distance', 'time']);
    expect(broken[3]).toEqual(['climb']);
    expect(best.distance?.value).toBe(20_000);
  });
  it('ignores short rides', () => {
    expect(records([ride(1, 0, 500)]).best.distance).toBeUndefined();
  });
});

describe('goalProgress', () => {
  it('sums this week only', () => {
    const g = goalProgress([r(MON + DAY, 20_000), r(MON - DAY, 30_000)], 50_000, NOW)!;
    expect(g.doneM).toBe(20_000);
    expect(g.ratio).toBeCloseTo(0.4);
  });
  it('is null without a goal', () => {
    expect(goalProgress([], null, NOW)).toBeNull();
  });
});
