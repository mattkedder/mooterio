import { describe, expect, it } from '@jest/globals';
import { backupFileName, parseBackup, planImport, settingsToRestore, spotKey, type Backup, type BackupPoint } from '../backup/format';

const ride = (startedAt: number) => ({
  title: 'Morning ride',
  startedAt,
  endedAt: startedAt + 3600_000,
  metrics: '{}',
  distanceM: 20000,
  movingMs: 3000_000,
  maxSpeedMps: 9,
  gapCount: 0,
  segments: [{ seq: 1, startedAt, endedAt: startedAt + 3600_000, endReason: 'finish', points: [[startedAt, -6.3, 106.6, 5, 6, 30] as BackupPoint] }],
});

const backup = (): Backup => ({
  app: 'mooterio',
  format: 1,
  appVersion: '1.1.0',
  exportedAt: 1,
  settings: { units: 'imperial', weightKg: '70' },
  rides: [ride(1000), ride(2000)],
  routes: [{ name: 'Loop', createdAt: 5, source: 'gpx', lengthM: 1000, points: '[]' }],
  spots: [{ name: 'Warung', category: 'food', lat: -6.3, lon: 106.6, createdAt: 9, rideStartedAt: 1000 }],
});

describe('backup format', () => {
  it('round-trips through JSON', () => {
    const b = parseBackup(JSON.stringify(backup()));
    expect(b.rides).toHaveLength(2);
    expect(b.rides[0].segments[0].points[0]).toEqual([1000, -6.3, 106.6, 5, 6, 30]);
  });

  it('rejects other files and newer formats', () => {
    expect(() => parseBackup('not json')).toThrow('not a Mooterio backup');
    expect(() => parseBackup(JSON.stringify({ app: 'other', rides: [] }))).toThrow('not a Mooterio backup');
    expect(() => parseBackup(JSON.stringify({ ...backup(), format: 99 }))).toThrow('newer Mooterio');
  });

  it('only adds what the phone does not have', () => {
    const b = backup();
    const plan = planImport(b, { rideStarts: new Set([1000]), routeKeys: new Set(['Loop|5']), spotKeys: new Set() });
    expect(plan.rides.map((r) => r.startedAt)).toEqual([2000]);
    expect(plan.skipped).toBe(1);
    expect(plan.routes).toHaveLength(0);
    expect(plan.spots).toHaveLength(1);
    // Importing again after that adds nothing.
    const again = planImport(b, { rideStarts: new Set([1000, 2000]), routeKeys: new Set(['Loop|5']), spotKeys: new Set([spotKey(b.spots[0])]) });
    expect(again.rides.length + again.routes.length + again.spots.length).toBe(0);
  });

  it('restores only settings the phone has not set', () => {
    const current = (k: string) => (k === 'units' ? 'metric' : null);
    expect(settingsToRestore(backup(), current)).toEqual([['weightKg', '70']]);
  });

  it('names files by date', () => {
    expect(backupFileName(new Date(2026, 11, 21).getTime())).toBe('mooterio-backup-2026-12-21.json');
  });
});
