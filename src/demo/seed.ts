/**
 * Sample data for the demo build only (EXPO_PUBLIC_DEMO=1): about two months
 * of rides on real road loops around BSD, plus spots, routes and settings.
 * Used for screenshots; never runs in the normal app.
 */
import { db } from '../db/database';
import { initialMetrics } from '../metrics/engine';
import { saveRoute } from '../route/routes';
import Storage from 'expo-sqlite/kv-store';
import { setGoalM } from '../settings/store';
import loops from './loops.json';

type Loop = { name: string; pts: [number, number, number][] };
const LOOPS = loops as Loop[];

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;
function dist(a: [number, number, number], b: [number, number, number]) {
  const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Small deterministic random generator, so the demo looks the same every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// [days ago, hour, minute, loop, title]
const PLAN: [number, number, number, number, string?][] = [
  [0, 5, 40, 5, 'Sunday Rumpin loop'],
  [2, 6, 10, 0],
  [4, 5, 50, 2],
  [6, 6, 30, 3, 'Saturday coffee ride'],
  [8, 5, 45, 1],
  [10, 6, 0, 0],
  [13, 5, 30, 6, 'Long Tigaraksa ride'],
  [15, 16, 30, 0],
  [17, 5, 50, 4],
  [20, 6, 15, 7, 'Parung explorer'],
  [22, 6, 0, 2],
  [24, 16, 45, 0],
  [27, 5, 35, 5],
  [29, 6, 0, 1],
  [31, 6, 20, 0],
  [34, 5, 40, 3],
  [36, 16, 10, 2],
  [38, 6, 0, 0],
  [41, 5, 45, 4, 'First Parung Panjang loop'],
  [43, 6, 30, 1],
  [45, 6, 0, 0],
  [48, 6, 15, 2],
  [52, 6, 30, 0, 'First ride with Mooterio'],
];

function simulate(loop: Loop, start: number, rand: () => number) {
  const base = 6.1 + rand() * 1.2; // 22–26 km/h
  const stops = new Set([Math.floor(loop.pts.length * 0.3), Math.floor(loop.pts.length * 0.62)]);
  const points: { ts: number; lat: number; lon: number; speed: number; alt: number }[] = [];
  let t = start;
  let distanceM = 0;
  let movingMs = 0;
  let maxSpeed = 0;
  const STEP = 3000;
  for (let i = 0; i + 1 < loop.pts.length; i++) {
    const a = loop.pts[i];
    const b = loop.pts[i + 1];
    const d = dist(a, b);
    const slope = d > 0 ? (b[2] - a[2]) / d : 0;
    let speed = base * (1 + 0.08 * Math.sin(t / 90000)) - slope * 40 + (rand() - 0.5) * 0.8;
    speed = Math.min(11, Math.max(3, speed));
    const n = Math.max(1, Math.round(d / speed / (STEP / 1000)));
    for (let k = 0; k < n; k++) {
      const f = k / n;
      points.push({
        ts: t,
        lat: a[0] + (b[0] - a[0]) * f + (rand() - 0.5) * 0.00003,
        lon: a[1] + (b[1] - a[1]) * f + (rand() - 0.5) * 0.00003,
        speed: speed + (rand() - 0.5) * 0.4,
        alt: a[2] + (b[2] - a[2]) * f + (rand() - 0.5) * 2,
      });
      t += STEP;
      movingMs += STEP;
    }
    distanceM += d;
    maxSpeed = Math.max(maxSpeed, speed);
    if (stops.has(i)) {
      // A rest or a traffic light: standing still for a few minutes.
      const until = t + 120000 + rand() * 360000;
      for (; t < until; t += STEP) points.push({ ts: t, lat: b[0], lon: b[1], speed: 0, alt: b[2] });
    }
  }
  const last = loop.pts[loop.pts.length - 1];
  points.push({ ts: t, lat: last[0], lon: last[1], speed: 0, alt: last[2] });
  return { points, distanceM, movingMs, maxSpeed, endedAt: t };
}

export function seedDemo() {
  if (db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM ride')?.n) return;
  const rand = rng(7);
  const now = Date.now();
  const insertPoint = db.prepareSync(
    'INSERT INTO track_point (ride_id, segment_id, ts, lat, lon, accuracy, speed, altitude) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  try {
    for (const [daysAgo, h, m, li, title] of PLAN) {
      const d = new Date(now - daysAgo * 86400000);
      d.setHours(h, m, 0, 0);
      const loop = LOOPS[li];
      const sim = simulate(loop, d.getTime(), rand);
      if (sim.endedAt > now) continue;
      const metrics = { ...initialMetrics(), distanceM: sim.distanceM, movingMs: sim.movingMs, maxSpeedMps: sim.maxSpeed };
      db.withTransactionSync(() => {
        const name = title ?? (h < 11 ? 'Morning ride' : 'Afternoon ride');
        const rideId = Number(
          db.runSync(
            "INSERT INTO ride (title, state, started_at, ended_at, metrics, distance_m, moving_ms, max_speed_mps) VALUES (?, 'SAVED', ?, ?, ?, ?, ?, ?)",
            name,
            d.getTime(),
            sim.endedAt,
            JSON.stringify(metrics),
            sim.distanceM,
            sim.movingMs,
            sim.maxSpeed
          ).lastInsertRowId
        );
        const segId = Number(
          db.runSync("INSERT INTO segment (ride_id, seq, started_at, ended_at, end_reason) VALUES (?, 1, ?, ?, 'FINISH')", rideId, d.getTime(), sim.endedAt)
            .lastInsertRowId
        );
        for (const p of sim.points) insertPoint.executeSync(rideId, segId, p.ts, p.lat, p.lon, 4 + rand() * 4, p.speed, p.alt);
      });
    }
  } finally {
    insertPoint.finalizeSync();
  }

  // Spots along the loops.
  const SPOTS: [number, number, string, string, number][] = [
    [5, 0.45, 'Rice field viewpoint', 'scenic', 0],
    [1, 0.35, 'Warung kopi Cisauk', 'cafe_food', 29],
    [4, 0.5, 'Bridge over Cisadane', 'landmark', 17],
    [6, 0.55, 'Shady rest stop', 'rest_stop', 13],
    [7, 0.4, 'Quiet village lane', 'hidden_gem', 20],
    [3, 0.6, 'Es kelapa stop', 'cafe_food', 6],
    [2, 0.5, 'Sunrise lake', 'scenic', 4],
  ];
  for (const [li, f, name, cat, daysAgo] of SPOTS) {
    const p = LOOPS[li].pts[Math.floor(LOOPS[li].pts.length * f)];
    db.runSync('INSERT INTO spot (name, category, lat, lon, created_at, ride_id) VALUES (?, ?, ?, ?, ?, NULL)', name, cat, p[0], p[1], now - daysAgo * 86400000 + 3600000);
  }

  // Saved routes and settings.
  for (const li of [6, 5]) saveRoute(LOOPS[li].name, 'planned', LOOPS[li].pts.map(([lat, lon, ele]) => ({ lat, lon, ele })));
  setGoalM(75000);
  Storage.setItemSync('weightKg', '65');
}
