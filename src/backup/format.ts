import { t } from '../i18n';
/**
 * Mooterio backup file: every saved ride (with its GPS track), route, spot and a few settings,
 * as one JSON file. Pure functions: parsing, checking and deciding what an import adds.
 */

export const BACKUP_APP = 'mooterio';
export const BACKUP_FORMAT = 1;

/** [time ms, lat, lon, accuracy m, speed m/s, altitude m] */
export type BackupPoint = [number, number, number, number | null, number | null, number | null];

export type BackupSegment = {
  seq: number;
  startedAt: number;
  endedAt: number | null;
  endReason: string | null;
  points: BackupPoint[];
};

export type BackupRide = {
  title: string;
  startedAt: number;
  endedAt: number | null;
  /** The ride's metrics JSON, as stored. */
  metrics: string;
  distanceM: number;
  movingMs: number;
  maxSpeedMps: number;
  gapCount: number;
  segments: BackupSegment[];
};

export type BackupRoute = { name: string; createdAt: number; source: string; lengthM: number; points: string };

export type BackupSpot = {
  name: string;
  category: string;
  lat: number;
  lon: number;
  createdAt: number;
  /** Start time of the ride it was pinned on (ride ids change between phones). */
  rideStartedAt: number | null;
};

export type Backup = {
  app: typeof BACKUP_APP;
  format: number;
  appVersion: string;
  exportedAt: number;
  settings: Record<string, string>;
  rides: BackupRide[];
  routes: BackupRoute[];
  spots: BackupSpot[];
};

/** Settings worth carrying to another phone (not tokens, folders or caches). */
export const BACKUP_SETTINGS = ['units', 'weightKg', 'heightCm', 'goal.weekM', 'plan.v1', 'theme'] as const;

export function backupFileName(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `mooterio-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}

/** Reads a backup file's text. Throws an Error with a message fit for the user. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(t('This is not a Mooterio backup file.'));
  }
  const b = data as Partial<Backup> | null;
  if (!b || b.app !== BACKUP_APP || !Array.isArray(b.rides)) throw new Error(t('This is not a Mooterio backup file.'));
  if (typeof b.format !== 'number' || b.format > BACKUP_FORMAT) {
    throw new Error(t('This backup comes from a newer Mooterio. Update the app, then import it again.'));
  }
  return {
    app: BACKUP_APP,
    format: b.format,
    appVersion: String(b.appVersion ?? ''),
    exportedAt: Number(b.exportedAt ?? 0),
    settings: b.settings && typeof b.settings === 'object' ? b.settings : {},
    rides: b.rides,
    routes: Array.isArray(b.routes) ? b.routes : [],
    spots: Array.isArray(b.spots) ? b.spots : [],
  };
}

export const routeKey = (r: { name: string; createdAt: number }) => `${r.name}|${r.createdAt}`;
export const spotKey = (s: { lat: number; lon: number; createdAt: number }) => `${s.lat.toFixed(6)}|${s.lon.toFixed(6)}|${s.createdAt}`;

export type Existing = { rideStarts: Set<number>; routeKeys: Set<string>; spotKeys: Set<string> };

/**
 * What an import adds: only items this phone does not have yet, so importing the
 * same file twice (or an older backup) never makes duplicates. Rides match on start time.
 */
export function planImport(b: Backup, existing: Existing) {
  const rides = b.rides.filter((r) => !existing.rideStarts.has(r.startedAt));
  const routes = b.routes.filter((r) => !existing.routeKeys.has(routeKey(r)));
  const spots = b.spots.filter((s) => !existing.spotKeys.has(spotKey(s)));
  return { rides, routes, spots, skipped: b.rides.length - rides.length };
}

/** Settings from the backup that this phone has not set itself. */
export function settingsToRestore(b: Backup, current: (key: string) => string | null): [string, string][] {
  return BACKUP_SETTINGS.filter((k) => typeof b.settings[k] === 'string' && current(k) === null).map((k) => [k, b.settings[k]]);
}
