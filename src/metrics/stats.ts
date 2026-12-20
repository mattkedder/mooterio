/** Aggregates over saved rides for the History dashboard. Pure functions, local time. */

export type RideLike = { startedAt: number; distanceM: number; movingMs: number; maxSpeedMps: number };

export type Totals = {
  rides: number;
  distanceM: number;
  movingMs: number;
  longestM: number;
  maxSpeedMps: number;
  kcal: number | null;
};

/** Monday 00:00 local time of the week that contains `ts`. */
export function startOfWeek(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const sinceMonday = (d.getDay() + 6) % 7; // Sun=0 → 6, Mon=1 → 0
  d.setDate(d.getDate() - sinceMonday);
  return d.getTime();
}

/** Start of the day `days` after `from` (handles daylight-saving shifts). */
function addDays(from: number, days: number): number {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/**
 * Estimated kcal for one ride: MET × body weight × moving hours.
 * MET by average moving speed, from the Compendium of Physical Activities (bicycling).
 */
export function rideKcal(movingMs: number, distanceM: number, weightKg: number): number {
  if (movingMs <= 0 || weightKg <= 0) return 0;
  const kmh = distanceM / 1000 / (movingMs / 3_600_000);
  const met = kmh < 16 ? 4.0 : kmh < 19.3 ? 6.8 : kmh < 22.5 ? 8.0 : kmh < 25.7 ? 10.0 : kmh < 30.6 ? 12.0 : 15.8;
  return met * weightKg * (movingMs / 3_600_000);
}

export function totals(rides: RideLike[], weightKg: number | null): Totals {
  const t: Totals = { rides: 0, distanceM: 0, movingMs: 0, longestM: 0, maxSpeedMps: 0, kcal: weightKg ? 0 : null };
  for (const r of rides) {
    t.rides += 1;
    t.distanceM += r.distanceM;
    t.movingMs += r.movingMs;
    t.longestM = Math.max(t.longestM, r.distanceM);
    t.maxSpeedMps = Math.max(t.maxSpeedMps, r.maxSpeedMps);
    if (t.kcal !== null && weightKg) t.kcal += rideKcal(r.movingMs, r.distanceM, weightKg);
  }
  return t;
}

export const inRange = (rides: RideLike[], from: number, to: number) =>
  rides.filter((r) => r.startedAt >= from && r.startedAt < to);

export type Bar = { from: number; distanceM: number; current: boolean };

/** Distance per day, Monday to Sunday, of the week containing `now`. */
export function dailyBars(rides: RideLike[], now: number): Bar[] {
  const week = startOfWeek(now);
  return Array.from({ length: 7 }, (_, i) => {
    const from = addDays(week, i);
    const to = addDays(week, i + 1);
    return {
      from,
      distanceM: inRange(rides, from, to).reduce((sum, r) => sum + r.distanceM, 0),
      current: now >= from && now < to,
    };
  });
}

/** Distance per week for the last `count` weeks, oldest first, ending with this week. */
export function weeklyBars(rides: RideLike[], now: number, count = 8): Bar[] {
  const thisWeek = startOfWeek(now);
  return Array.from({ length: count }, (_, i) => {
    const from = addDays(thisWeek, (i - (count - 1)) * 7);
    const to = addDays(from, 7);
    return {
      from,
      distanceM: inRange(rides, from, to).reduce((sum, r) => sum + r.distanceM, 0),
      current: i === count - 1,
    };
  });
}

/** Totals for this week and last week (for the "vs last week" change). */
export function thisAndLastWeek(rides: RideLike[], now: number, weightKg: number | null) {
  const thisWeek = startOfWeek(now);
  const lastWeek = addDays(thisWeek, -7);
  return {
    current: totals(inRange(rides, thisWeek, addDays(thisWeek, 7)), weightKg),
    previous: totals(inRange(rides, lastWeek, thisWeek), weightKg),
  };
}
