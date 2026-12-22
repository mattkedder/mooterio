/* Runs the real ride storage code on an in-memory SQLite database. */
import { beforeEach, expect, jest, test } from '@jest/globals';
import { db } from '../db/database';
import { createRide, deleteAllRides, getActiveRide, getRide, pauseRide } from '../db/rides';
import { breakSegment } from '../metrics/engine';
import { ingestFixes } from '../recording/ingest';
import { isStalled, noteInterruption, pendingInterruption, saveActiveRide } from '../recording/interruption';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockKv.get(k) ?? null,
    setItemSync: (k: string, v: string) => void mockKv.set(k, v),
    removeItemSync: (k: string) => void mockKv.delete(k),
  },
}));
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: () => {
    const { DatabaseSync } = jest.requireActual<any>('node:sqlite');
    const d = new DatabaseSync(':memory:');
    return {
      execSync: (q: string) => d.exec(q),
      runSync: (q: string, ...p: unknown[]) => {
        const r = d.prepare(q).run(...p);
        return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
      },
      getFirstSync: (q: string, ...p: unknown[]) => d.prepare(q).get(...p) ?? null,
      getAllSync: (q: string, ...p: unknown[]) => d.prepare(q).all(...p),
      withTransactionSync: (f: () => void) => {
        d.exec('BEGIN');
        try {
          f();
          d.exec('COMMIT');
        } catch (e) {
          d.exec('ROLLBACK');
          throw e;
        }
      },
    };
  },
}));

const T0 = 1_700_000_000_000;
const MIN = 60_000;
/** Rides north at 5 m/s, one fix per second. */
const ride = (fromTs: number, seconds: number, startM: number) =>
  ingestFixes(
    Array.from({ length: seconds }, (_, i) => ({
      ts: fromTs + i * 1000, lat: -6.3 + (startM + i * 5) / 111_195, lon: 106.6, accuracy: 5, speed: 5, altitude: 40,
    }))
  );
/** Phone on a table at home. */
const still = (fromTs: number, seconds: number, atM: number) =>
  ingestFixes(
    Array.from({ length: seconds }, (_, i) => ({
      ts: fromTs + i * 1000, lat: -6.3 + atM / 111_195, lon: 106.6, accuracy: 5, speed: 0, altitude: 40,
    }))
  );
const points = (id: number) => db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM track_point WHERE ride_id = ?', id)!.n;
const segs = (id: number) => db.getAllSync<{ ended_at: number | null }>('SELECT ended_at FROM segment WHERE ride_id = ?', id);

let id = 0;
const lastAt = T0 + 599_000;
beforeEach(() => {
  deleteAllRides();
  mockKv.clear();
  id = createRide(T0);
  ride(T0, 600, 0); // 10 min, about 3 km
});

test('phone died, opened at home hours later, Finish: ends at the last point, home points dropped', () => {
  const before = getRide(id)!;
  noteInterruption(lastAt + 300 * MIN);
  still(lastAt + 300 * MIN, 60, 6000); // arrives before the rider answers
  expect(points(id)).toBe(660);
  expect(pendingInterruption(getActiveRide())?.lastAt).toBe(lastAt);
  saveActiveRide(getActiveRide()!, lastAt + 302 * MIN);
  const saved = getRide(id)!;
  expect(saved).toMatchObject({ state: 'SAVED', endedAt: lastAt, distanceM: before.distanceM, movingMs: before.movingMs, gapCount: 0 });
  expect(points(id)).toBe(600);
  expect(segs(id)).toEqual([{ ended_at: lastAt }]);
  expect(pendingInterruption(saved)).toBeNull();
});

test('restarted on the road and just kept riding: stops asking and keeps every point', () => {
  noteInterruption(lastAt + 20 * MIN);
  ride(lastAt + 20 * MIN, 300, 3000);
  expect(pendingInterruption(getActiveRide())).toBeNull();
  const end = lastAt + 20 * MIN + 300_000;
  saveActiveRide(getActiveRide()!, end);
  expect(points(id)).toBe(900);
  expect(getRide(id)!.endedAt).toBe(end);
  expect(segs(id)).toHaveLength(2);
});

test('killed again before answering: still remembers the first moment', () => {
  noteInterruption(lastAt + 60 * MIN);
  still(lastAt + 60 * MIN, 10, 3000);
  noteInterruption(lastAt + 120 * MIN);
  expect(pendingInterruption(getActiveRide())?.lastAt).toBe(lastAt);
});

test('short break continues without asking', () => {
  noteInterruption(lastAt + 2 * MIN);
  expect(pendingInterruption(getActiveRide())).toBeNull();
});

test('paused ride finished later ends at the pause', () => {
  const r = getActiveRide()!;
  pauseRide(r, lastAt + 1000, breakSegment(r.metrics));
  noteInterruption(lastAt + 300 * MIN);
  expect(pendingInterruption(getActiveRide())).toBeNull();
  saveActiveRide(getActiveRide()!, lastAt + 300 * MIN);
  expect(getRide(id)!.endedAt).toBe(lastAt + 1000);
});

test('normal finish ends now', () => {
  saveActiveRide(getActiveRide()!, lastAt + 5000);
  expect(getRide(id)!.endedAt).toBe(lastAt + 5000);
});

test('stalled only while recording without new points', () => {
  const r = getActiveRide()!;
  expect(isStalled(r, lastAt + 30_000)).toBe(false);
  expect(isStalled(r, lastAt + 2 * MIN)).toBe(true);
  expect(isStalled({ ...r, state: 'PAUSED' }, lastAt + 2 * MIN)).toBe(false);
});
