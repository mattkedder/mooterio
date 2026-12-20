import * as SQLite from 'expo-sqlite';

export const db = SQLite.openDatabaseSync('tuntun.db');

const MIGRATIONS: string[] = [
  // 1: rides, segments, track points
  `
  CREATE TABLE ride (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    state TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    current_segment_id INTEGER,
    metrics TEXT NOT NULL,
    distance_m REAL NOT NULL DEFAULT 0,
    moving_ms INTEGER NOT NULL DEFAULT 0,
    max_speed_mps REAL NOT NULL DEFAULT 0,
    gap_count INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE segment (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ride_id INTEGER NOT NULL REFERENCES ride(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    end_reason TEXT
  );
  CREATE TABLE track_point (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ride_id INTEGER NOT NULL REFERENCES ride(id) ON DELETE CASCADE,
    segment_id INTEGER NOT NULL REFERENCES segment(id) ON DELETE CASCADE,
    ts INTEGER NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    accuracy REAL,
    speed REAL,
    altitude REAL
  );
  CREATE INDEX track_point_ride_ts ON track_point (ride_id, ts);
  CREATE INDEX segment_ride ON segment (ride_id, seq);
  CREATE INDEX ride_state ON ride (state, started_at);
  `,
  // 2: saved routes to follow
  `
  CREATE TABLE route (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    source TEXT NOT NULL,
    length_m REAL NOT NULL,
    points TEXT NOT NULL
  );
  `,
  // 3: spots pinned while exploring
  `
  CREATE TABLE spot (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'other',
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    created_at INTEGER NOT NULL,
    ride_id INTEGER
  );
  `,
];

function migrate() {
  db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    db.withTransactionSync(() => {
      db.execSync(sql);
      db.execSync(`PRAGMA user_version = ${version + 1}`);
    });
    version++;
  }
}

migrate();
