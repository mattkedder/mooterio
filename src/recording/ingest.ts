import type { Fix } from '../domain/types';
import { appendFixes, getActiveRide, updateMetrics } from '../db/rides';
import { step } from '../metrics/engine';

/**
 * Feeds a batch of GPS fixes into the active ride. Called by the background
 * location task; everything it needs is read from and written to SQLite,
 * because it may run with no UI and in a fresh JS context.
 */
export function ingestFixes(fixes: Fix[]) {
  const ride = getActiveRide();
  if (!ride) return;

  // Android may hand over a cached fix from before Start: drop it.
  const fresh = fixes.filter((f) => f.ts >= ride.startedAt).sort((a, b) => a.ts - b.ts);
  if (fresh.length === 0) return;

  let metrics = ride.metrics;
  if (ride.state === 'PAUSED') {
    // Keep the GPS indicator alive while paused, but record nothing.
    const latest = fresh[fresh.length - 1];
    metrics = { ...metrics, lastAccuracyM: latest.accuracy, lastFixAt: latest.ts };
    updateMetrics(ride.id, metrics);
    return;
  }

  const accepted: { fix: Fix; gap: boolean }[] = [];
  for (const fix of fresh) {
    const r = step(metrics, fix);
    metrics = r.state;
    if (r.result.accepted) accepted.push({ fix, gap: r.result.gap });
  }
  if (accepted.length > 0) appendFixes(ride, accepted, metrics);
  else updateMetrics(ride.id, metrics);
}
