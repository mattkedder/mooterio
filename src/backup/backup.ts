/** Export and import of the Mooterio backup file (see format.ts). */
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework as SAF, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Storage from 'expo-sqlite/kv-store';
import { chooseExportFolder, getExportFolder } from '../connect/export';
import { db } from '../db/database';
import {
  BACKUP_APP,
  BACKUP_FORMAT,
  BACKUP_SETTINGS,
  backupFileName,
  parseBackup,
  planImport,
  routeKey,
  settingsToRestore,
  spotKey,
  type Backup,
  type BackupPoint,
} from './format';
import { reloadPlan } from '../plan/store';
import { t } from '../i18n';

type RideRow = {
  id: number;
  title: string;
  started_at: number;
  ended_at: number | null;
  metrics: string;
  distance_m: number;
  moving_ms: number;
  max_speed_mps: number;
  gap_count: number;
};
type SegRow = { id: number; seq: number; started_at: number; ended_at: number | null; end_reason: string | null };
type RouteRow = { name: string; created_at: number; source: string; length_m: number; points: string };
type SpotRow = { name: string; category: string; lat: number; lon: number; created_at: number; ride_started_at: number | null };

/** Everything saved on this phone, as a backup object. Rides still recording are left out. */
export function collectBackup(now = Date.now()): Backup {
  const rides = db.getAllSync<RideRow>("SELECT * FROM ride WHERE state = 'SAVED' ORDER BY started_at").map((r) => ({
    title: r.title,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    metrics: r.metrics,
    distanceM: r.distance_m,
    movingMs: r.moving_ms,
    maxSpeedMps: r.max_speed_mps,
    gapCount: r.gap_count,
    segments: db.getAllSync<SegRow>('SELECT * FROM segment WHERE ride_id = ? ORDER BY seq', r.id).map((sg) => ({
      seq: sg.seq,
      startedAt: sg.started_at,
      endedAt: sg.ended_at,
      endReason: sg.end_reason,
      points: db
        .getAllSync<{ ts: number; lat: number; lon: number; accuracy: number | null; speed: number | null; altitude: number | null }>(
          'SELECT ts, lat, lon, accuracy, speed, altitude FROM track_point WHERE segment_id = ? ORDER BY ts',
          sg.id
        )
        .map((p): BackupPoint => [p.ts, p.lat, p.lon, p.accuracy, p.speed, p.altitude]),
    })),
  }));
  const routes = db.getAllSync<RouteRow>('SELECT * FROM route ORDER BY created_at').map((r) => ({
    name: r.name,
    createdAt: r.created_at,
    source: r.source,
    lengthM: r.length_m,
    points: r.points,
  }));
  const spots = db
    .getAllSync<SpotRow>(
      'SELECT s.name, s.category, s.lat, s.lon, s.created_at, r.started_at AS ride_started_at FROM spot s LEFT JOIN ride r ON r.id = s.ride_id ORDER BY s.created_at'
    )
    .map((s) => ({ name: s.name, category: s.category, lat: s.lat, lon: s.lon, createdAt: s.created_at, rideStartedAt: s.ride_started_at }));
  const settings: Record<string, string> = {};
  for (const k of BACKUP_SETTINGS) {
    const v = Storage.getItemSync(k);
    if (v !== null) settings[k] = v;
  }
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    appVersion: Constants.expoConfig?.version ?? '',
    exportedAt: now,
    settings,
    rides,
    routes,
    spots,
  };
}

/** Writes the backup to the cache folder; returns the file. */
function writeBackupFile(): { file: File; rides: number } {
  const b = collectBackup();
  const file = new File(Paths.cache, backupFileName(b.exportedAt));
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(b));
  return { file, rides: b.rides.length };
}

/** Opens the share sheet with a fresh backup (Drive, WhatsApp, Bluetooth…). */
export async function shareBackup(): Promise<number> {
  const { file, rides } = writeBackupFile();
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('Save Mooterio backup') });
  return rides;
}

/**
 * Saves a fresh backup into the ride files folder (asks for one the first time).
 * Returns the file name, or null if no folder was chosen.
 */
export async function saveBackupToFolder(): Promise<{ name: string; folder: string } | null> {
  let folder = getExportFolder() ?? (await chooseExportFolder());
  if (!folder) return null;
  const b = collectBackup();
  const name = backupFileName(b.exportedAt);
  let uri: string;
  try {
    uri = await SAF.createFileAsync(folder, name, 'application/json');
  } catch {
    // Access to the old folder was lost: ask again once.
    folder = await chooseExportFolder();
    if (!folder) return null;
    uri = await SAF.createFileAsync(folder, name, 'application/json');
  }
  await writeAsStringAsync(uri, JSON.stringify(b));
  return { name: decodeURIComponent(uri).split('/').pop() ?? name, folder };
}

/** Lets the user pick a backup file and reads it. Null if they backed out. */
export async function pickBackup(): Promise<Backup | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets[0]) return null;
  return parseBackup(await new File(res.assets[0].uri).text());
}

/** What importing this backup would add to the phone. */
export function previewImport(b: Backup) {
  const rideStarts = new Set(db.getAllSync<{ started_at: number }>('SELECT started_at FROM ride').map((r) => r.started_at));
  const routeKeys = new Set(
    db.getAllSync<{ name: string; created_at: number }>('SELECT name, created_at FROM route').map((r) => routeKey({ name: r.name, createdAt: r.created_at }))
  );
  const spotKeys = new Set(
    db
      .getAllSync<{ lat: number; lon: number; created_at: number }>('SELECT lat, lon, created_at FROM spot')
      .map((s) => spotKey({ lat: s.lat, lon: s.lon, createdAt: s.created_at }))
  );
  return planImport(b, { rideStarts, routeKeys, spotKeys });
}

/** Adds the backup's new rides, routes and spots in one transaction. */
export function importBackup(b: Backup) {
  const plan = previewImport(b);
  db.withTransactionSync(() => {
    const insertPoint = db.prepareSync(
      'INSERT INTO track_point (ride_id, segment_id, ts, lat, lon, accuracy, speed, altitude) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    try {
      for (const r of plan.rides) {
        const rideId = db.runSync(
          "INSERT INTO ride (title, state, started_at, ended_at, metrics, distance_m, moving_ms, max_speed_mps, gap_count) VALUES (?, 'SAVED', ?, ?, ?, ?, ?, ?, ?)",
          r.title,
          r.startedAt,
          r.endedAt,
          r.metrics,
          r.distanceM,
          r.movingMs,
          r.maxSpeedMps,
          r.gapCount
        ).lastInsertRowId;
        for (const sg of r.segments) {
          const segId = db.runSync(
            'INSERT INTO segment (ride_id, seq, started_at, ended_at, end_reason) VALUES (?, ?, ?, ?, ?)',
            rideId,
            sg.seq,
            sg.startedAt,
            sg.endedAt,
            sg.endReason
          ).lastInsertRowId;
          for (const [ts, lat, lon, acc, speed, alt] of sg.points) insertPoint.executeSync(rideId, segId, ts, lat, lon, acc, speed, alt);
        }
      }
    } finally {
      insertPoint.finalizeSync();
    }
    for (const r of plan.routes) {
      db.runSync('INSERT INTO route (name, created_at, source, length_m, points) VALUES (?, ?, ?, ?, ?)', r.name, r.createdAt, r.source, r.lengthM, r.points);
    }
    // Spots keep the link to their ride through its start time.
    const rideIdByStart = new Map(db.getAllSync<{ id: number; started_at: number }>('SELECT id, started_at FROM ride').map((r) => [r.started_at, r.id]));
    for (const s of plan.spots) {
      const rideId = s.rideStartedAt !== null ? (rideIdByStart.get(s.rideStartedAt) ?? null) : null;
      db.runSync('INSERT INTO spot (name, category, lat, lon, created_at, ride_id) VALUES (?, ?, ?, ?, ?, ?)', s.name, s.category, s.lat, s.lon, s.createdAt, rideId);
    }
  });
  const restored = settingsToRestore(b, (k) => Storage.getItemSync(k));
  for (const [k, v] of restored) Storage.setItemSync(k, v);
  reloadPlan();
  return { rides: plan.rides.length, routes: plan.routes.length, spots: plan.spots.length, skipped: plan.skipped, settings: restored.length };
}
