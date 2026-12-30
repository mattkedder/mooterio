import type { Fix, RideState, SegmentEndReason } from '../domain/types';
import { initialMetrics, type MetricsState } from '../metrics/engine';
import { db } from './database';
import { t, allLanguages } from '../i18n';

export type Ride = {
  id: number;
  title: string;
  state: RideState;
  startedAt: number;
  endedAt: number | null;
  currentSegmentId: number | null;
  metrics: MetricsState;
  distanceM: number;
  movingMs: number;
  maxSpeedMps: number;
  gapCount: number;
};

type RideRow = {
  id: number;
  title: string;
  state: RideState;
  started_at: number;
  ended_at: number | null;
  current_segment_id: number | null;
  metrics: string;
  distance_m: number;
  moving_ms: number;
  max_speed_mps: number;
  gap_count: number;
};

export type Segment = {
  id: number;
  seq: number;
  startedAt: number;
  endedAt: number | null;
  endReason: SegmentEndReason | null;
};

const toRide = (r: RideRow): Ride => ({
  id: r.id,
  title: r.title,
  state: r.state,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  currentSegmentId: r.current_segment_id,
  metrics: JSON.parse(r.metrics),
  distanceM: r.distance_m,
  movingMs: r.moving_ms,
  maxSpeedMps: r.max_speed_mps,
  gapCount: r.gap_count,
});

export function defaultTitle(startedAt: number): string {
  const d = new Date(startedAt);
  const h = d.getHours();
  return t(h < 11 ? 'Morning ride' : h < 15 ? 'Midday ride' : h < 18 ? 'Afternoon ride' : 'Evening ride');
}
/** Whether a ride still has the title it got by itself, in either language. */
export function isDefaultTitle(title: string, startedAt: number): boolean {
  return allLanguages(() => defaultTitle(startedAt)).includes(title);
}

/** The ride being recorded or paused, if any. */
export function getActiveRide(): Ride | null {
  const r = db.getFirstSync<RideRow>(
    "SELECT * FROM ride WHERE state IN ('RECORDING', 'PAUSED') ORDER BY id DESC LIMIT 1"
  );
  return r ? toRide(r) : null;
}

export function getRide(id: number): Ride | null {
  const r = db.getFirstSync<RideRow>('SELECT * FROM ride WHERE id = ?', id);
  return r ? toRide(r) : null;
}

export function listSavedRides(): Ride[] {
  return db
    .getAllSync<RideRow>("SELECT * FROM ride WHERE state = 'SAVED' ORDER BY started_at DESC")
    .map(toRide);
}

function openSegment(rideId: number, startedAt: number): number {
  const seq =
    (db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM segment WHERE ride_id = ?', rideId)?.n ?? 0) + 1;
  const r = db.runSync('INSERT INTO segment (ride_id, seq, started_at) VALUES (?, ?, ?)', rideId, seq, startedAt);
  db.runSync('UPDATE ride SET current_segment_id = ? WHERE id = ?', r.lastInsertRowId, rideId);
  return r.lastInsertRowId;
}

function closeSegment(segmentId: number, endedAt: number, reason: SegmentEndReason) {
  db.runSync('UPDATE segment SET ended_at = ?, end_reason = ? WHERE id = ? AND ended_at IS NULL', endedAt, reason, segmentId);
}

function segmentHasPoints(segmentId: number): boolean {
  return !!db.getFirstSync('SELECT 1 FROM track_point WHERE segment_id = ? LIMIT 1', segmentId);
}

export function createRide(startedAt: number): number {
  let id = 0;
  db.withTransactionSync(() => {
    const r = db.runSync(
      "INSERT INTO ride (title, state, started_at, metrics) VALUES (?, 'RECORDING', ?, ?)",
      defaultTitle(startedAt),
      startedAt,
      JSON.stringify(initialMetrics())
    );
    id = r.lastInsertRowId;
    openSegment(id, startedAt);
  });
  return id;
}

function saveMetrics(rideId: number, m: MetricsState) {
  db.runSync(
    'UPDATE ride SET metrics = ?, distance_m = ?, moving_ms = ?, max_speed_mps = ?, gap_count = ? WHERE id = ?',
    JSON.stringify(m),
    m.distanceM,
    m.movingMs,
    m.maxSpeedMps,
    m.gapCount,
    rideId
  );
}

export function pauseRide(ride: Ride, now: number, metrics: MetricsState) {
  db.withTransactionSync(() => {
    if (ride.currentSegmentId) closeSegment(ride.currentSegmentId, now, 'PAUSE');
    db.runSync("UPDATE ride SET state = 'PAUSED' WHERE id = ?", ride.id);
    saveMetrics(ride.id, metrics);
  });
}

export function resumeRide(ride: Ride, now: number, metrics: MetricsState) {
  db.withTransactionSync(() => {
    openSegment(ride.id, now);
    db.runSync("UPDATE ride SET state = 'RECORDING' WHERE id = ?", ride.id);
    saveMetrics(ride.id, metrics);
  });
}

/** When the ride was last paused, if it was. */
export function lastPauseAt(rideId: number): number | null {
  return (
    db.getFirstSync<{ t: number | null }>(
      "SELECT MAX(ended_at) AS t FROM segment WHERE ride_id = ? AND end_reason = 'PAUSE'",
      rideId
    )?.t ?? null
  );
}

/**
 * Saves the ride as ended at `endedAt`. With `metrics`, the ride also goes back to how it
 * stood then: points recorded later (e.g. at home, after the phone was charged) are dropped.
 */
export function finishRideAt(ride: Ride, endedAt: number, metrics?: MetricsState) {
  db.withTransactionSync(() => {
    if (metrics) {
      db.runSync('DELETE FROM track_point WHERE ride_id = ? AND ts > ?', ride.id, endedAt);
      db.runSync('DELETE FROM segment WHERE ride_id = ? AND seq > 1 AND started_at > ?', ride.id, endedAt);
      db.runSync('UPDATE segment SET ended_at = ? WHERE ride_id = ? AND ended_at > ?', endedAt, ride.id, endedAt);
      saveMetrics(ride.id, metrics);
    }
    db.runSync(
      "UPDATE segment SET ended_at = ?, end_reason = 'FINISH' WHERE ride_id = ? AND ended_at IS NULL",
      endedAt,
      ride.id
    );
    db.runSync(
      "UPDATE ride SET state = 'SAVED', ended_at = ?, current_segment_id = NULL WHERE id = ?",
      endedAt,
      ride.id
    );
  });
}

/**
 * Stores accepted fixes and the new metrics in one transaction.
 * `startsSegment[i]` with `gap` marks a fix that follows a long GPS gap.
 */
export function appendFixes(
  ride: Ride,
  accepted: { fix: Fix; gap: boolean }[],
  metrics: MetricsState
) {
  db.withTransactionSync(() => {
    let segmentId = ride.currentSegmentId ?? openSegment(ride.id, accepted[0]?.fix.ts ?? Date.now());
    for (const { fix, gap } of accepted) {
      if (gap && segmentHasPoints(segmentId)) {
        closeSegment(segmentId, fix.ts, 'GPS_GAP');
        segmentId = openSegment(ride.id, fix.ts);
      }
      db.runSync(
        'INSERT INTO track_point (ride_id, segment_id, ts, lat, lon, accuracy, speed, altitude) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ride.id,
        segmentId,
        fix.ts,
        fix.lat,
        fix.lon,
        fix.accuracy,
        fix.speed,
        fix.altitude
      );
    }
    saveMetrics(ride.id, metrics);
  });
}

/** Saves metrics only (e.g. accuracy updates from rejected fixes). */
export function updateMetrics(rideId: number, metrics: MetricsState) {
  saveMetrics(rideId, metrics);
}

export function renameRide(id: number, title: string) {
  db.runSync('UPDATE ride SET title = ? WHERE id = ?', title.trim() || t('Ride'), id);
}

export function deleteRide(id: number) {
  db.runSync('DELETE FROM ride WHERE id = ?', id);
}

export function deleteAllRides() {
  db.runSync("DELETE FROM ride WHERE state = 'SAVED'");
}

/** A stored point with its row and segment, for following a ride that is still recording. */
export type StoredFix = Fix & { id: number; segmentId: number };

/**
 * Points of a ride stored after row `afterId`, oldest first. The live map asks only for what
 * is new, so a long ride costs no more to follow than a short one.
 */
export function getPointsAfter(rideId: number, afterId: number): StoredFix[] {
  return db.getAllSync<StoredFix>(
    'SELECT id, segment_id AS segmentId, ts, lat, lon, accuracy, speed, altitude FROM track_point WHERE ride_id = ? AND id > ? ORDER BY id',
    rideId,
    afterId
  );
}

export function getSegmentsWithPoints(rideId: number): { segment: Segment; points: Fix[] }[] {
  const segs = db.getAllSync<{ id: number; seq: number; started_at: number; ended_at: number | null; end_reason: SegmentEndReason | null }>(
    'SELECT * FROM segment WHERE ride_id = ? ORDER BY seq',
    rideId
  );
  return segs.map((s) => ({
    segment: { id: s.id, seq: s.seq, startedAt: s.started_at, endedAt: s.ended_at, endReason: s.end_reason },
    points: db.getAllSync<Fix>(
      'SELECT ts, lat, lon, accuracy, speed, altitude FROM track_point WHERE segment_id = ? ORDER BY ts',
      s.id
    ),
  }));
}
