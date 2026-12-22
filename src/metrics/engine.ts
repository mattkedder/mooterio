import type { Fix } from '../domain/types';
import { haversineM, median } from './geo';

/**
 * Metric definitions from PLAN.md §5 (v0.1). Starting values, to be calibrated.
 */
export const METRICS_CONFIG = {
  /** Reject fixes less accurate than this. */
  maxAccuracyM: 25,
  /** Reject fixes implying a jump faster than this from the previous accepted fix. */
  maxImpliedSpeedMps: 100 / 3.6,
  /** At or above this filtered speed the rider counts as moving. */
  movingMinMps: 3 / 3.6,
  /** A pause between accepted fixes longer than this starts a new segment. */
  gapMs: 30_000,
  /** Median window for the filtered speed. */
  speedWindow: 3,
} as const;

/**
 * Incremental metrics state. Plain JSON so the background task can persist it
 * between batches (it may run with no UI and in a fresh JS context).
 */
export type MetricsState = {
  distanceM: number;
  movingMs: number;
  maxSpeedMps: number;
  /** Last accepted fix in the current segment; null at a segment start. */
  last: Fix | null;
  recentSpeeds: number[];
  /** Filtered current speed, null until known. */
  currentSpeedMps: number | null;
  /** Accuracy of the latest fix received, accepted or not (for the GPS indicator). */
  lastAccuracyM: number | null;
  /** Time of the latest fix received, accepted or not: shows that recording is alive. */
  lastFixAt?: number;
  /** Number of segment starts caused by long GPS gaps. */
  gapCount: number;
};

export type RejectReason = 'accuracy' | 'non-monotonic' | 'spike';

export type StepResult =
  | { accepted: true; startsSegment: boolean; gap: boolean }
  | { accepted: false; reason: RejectReason };

export function initialMetrics(): MetricsState {
  return {
    distanceM: 0,
    movingMs: 0,
    maxSpeedMps: 0,
    last: null,
    recentSpeeds: [],
    currentSpeedMps: null,
    lastAccuracyM: null,
    gapCount: 0,
  };
}

/** Ends the current segment (pause, resume): no distance or time is counted across it. */
export function breakSegment(state: MetricsState): MetricsState {
  return { ...state, last: null, recentSpeeds: [], currentSpeedMps: null };
}

function validSpeed(speed: number | null): speed is number {
  return speed !== null && Number.isFinite(speed) && speed >= 0;
}

/** Feeds one fix into the metrics. Returns the new state and whether the fix was accepted. */
export function step(state: MetricsState, fix: Fix): { state: MetricsState; result: StepResult } {
  const cfg = METRICS_CONFIG;
  const next: MetricsState = {
    ...state,
    lastAccuracyM: fix.accuracy,
    lastFixAt: Math.max(state.lastFixAt ?? 0, fix.ts),
  };

  if (fix.accuracy === null || fix.accuracy > cfg.maxAccuracyM) {
    return { state: next, result: { accepted: false, reason: 'accuracy' } };
  }

  let last = state.last;
  let gap = false;
  if (last && fix.ts <= last.ts) {
    return { state: next, result: { accepted: false, reason: 'non-monotonic' } };
  }
  if (last && fix.ts - last.ts > cfg.gapMs) {
    gap = true;
    last = null;
    next.recentSpeeds = [];
    next.gapCount = state.gapCount + 1;
  }

  let d = 0;
  let dtMs = 0;
  if (last) {
    d = haversineM(last.lat, last.lon, fix.lat, fix.lon);
    dtMs = fix.ts - last.ts;
    if (d / (dtMs / 1000) > cfg.maxImpliedSpeedMps) {
      return { state: next, result: { accepted: false, reason: 'spike' } };
    }
  }

  const raw = validSpeed(fix.speed) ? fix.speed : last ? d / (dtMs / 1000) : null;
  if (raw !== null) {
    next.recentSpeeds = [...next.recentSpeeds, raw].slice(-cfg.speedWindow);
  }
  const filtered = next.recentSpeeds.length > 0 ? median(next.recentSpeeds) : null;
  next.currentSpeedMps = filtered;

  // Distance and moving time only count while moving, so GPS drift at a
  // standstill (traffic lights) does not add fake distance.
  if (last && filtered !== null && filtered >= cfg.movingMinMps) {
    next.distanceM = state.distanceM + d;
    next.movingMs = state.movingMs + dtMs;
  }
  // Max speed needs a full median window so a single spike cannot set it.
  if (filtered !== null && next.recentSpeeds.length >= cfg.speedWindow) {
    next.maxSpeedMps = Math.max(state.maxSpeedMps, filtered);
  }

  next.last = fix;
  return { state: next, result: { accepted: true, startsSegment: last === null, gap } };
}

export function averageSpeedMps(state: Pick<MetricsState, 'distanceM' | 'movingMs'>): number | null {
  return state.movingMs > 0 ? state.distanceM / (state.movingMs / 1000) : null;
}
