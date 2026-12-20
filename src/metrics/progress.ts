/** Riding progress: consistency, personal records and the weekly goal. Pure functions, local time. */
import { startOfWeek } from './stats';

/** Rides shorter than this (tests, accidental starts) are left out of stats. */
export const MIN_STATS_M = 1000;

export type RideNumbers = { id: number; startedAt: number; distanceM: number; movingMs: number; climbM: number | null; maxSpeedMps: number };

export const counts = <T extends { distanceM: number }>(rides: T[]) => rides.filter((r) => r.distanceM >= MIN_STATS_M);

const WEEK = 7 * 86_400_000;
/** Week index; startOfWeek handles local time and DST, the rounding absorbs the hour. */
const weekNo = (ts: number) => Math.round(startOfWeek(ts) / WEEK);

export type Consistency = { streak: number; bestStreak: number; activeWeeks: number; ridesPerWeek: number };

/**
 * Weeks in a row with at least one ride. The current week only extends the streak
 * once ridden, so the streak is not lost on Monday morning.
 */
export function consistency(rides: { startedAt: number; distanceM: number }[], now: number, window = 8): Consistency {
  const weeks = new Set(counts(rides).map((r) => weekNo(r.startedAt)));
  const thisWeek = weekNo(now);
  let w = weeks.has(thisWeek) ? thisWeek : thisWeek - 1;
  let streak = 0;
  while (weeks.has(w)) {
    streak++;
    w--;
  }
  let bestStreak = 0;
  for (const wk of weeks) {
    if (weeks.has(wk - 1)) continue;
    let n = 0;
    while (weeks.has(wk + n)) n++;
    bestStreak = Math.max(bestStreak, n);
  }
  const recent = counts(rides).filter((r) => weekNo(r.startedAt) > thisWeek - window);
  const activeWeeks = new Set(recent.map((r) => weekNo(r.startedAt))).size;
  return { streak, bestStreak, activeWeeks, ridesPerWeek: recent.length / window };
}

export type RecordKind = 'distance' | 'time' | 'climb' | 'speed';
export const RECORD_LABEL: Record<RecordKind, string> = {
  distance: 'Longest ride',
  time: 'Longest time',
  climb: 'Most climbing',
  speed: 'Top speed',
};
type Best = { value: number; rideId: number; at: number };

const valueOf = (r: RideNumbers, k: RecordKind) =>
  k === 'distance' ? r.distanceM : k === 'time' ? r.movingMs : k === 'climb' ? (r.climbM ?? 0) : r.maxSpeedMps;

/**
 * Personal records, and which rides set a new one. A record only counts as "new"
 * when it beats an earlier ride, so the very first ride is the baseline, not a record.
 */
export function records(rides: RideNumbers[]) {
  const kinds: RecordKind[] = ['distance', 'time', 'climb', 'speed'];
  const best: Partial<Record<RecordKind, Best>> = {};
  const broken: Record<number, RecordKind[]> = {};
  for (const r of [...counts(rides)].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const k of kinds) {
      const v = valueOf(r, k);
      if (v <= 0) continue;
      const prev = best[k];
      if (!prev || v > prev.value) {
        if (prev) (broken[r.id] ??= []).push(k);
        best[k] = { value: v, rideId: r.id, at: r.startedAt };
      }
    }
  }
  return { best, broken };
}

/** This week's distance towards a goal (0..1+), or null without a goal. */
export function goalProgress(rides: { startedAt: number; distanceM: number }[], goalM: number | null, now: number) {
  if (!goalM) return null;
  const from = startOfWeek(now);
  const doneM = counts(rides)
    .filter((r) => startOfWeek(r.startedAt) === from)
    .reduce((s, r) => s + r.distanceM, 0);
  return { doneM, goalM, ratio: doneM / goalM };
}
