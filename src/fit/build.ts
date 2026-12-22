/**
 * Builds a FIT activity file, the format bike computers write.
 * Only what a ride needs: file id, timer events (pauses), track records, one lap, one session.
 * Field numbers and scales come from Garmin's public FIT profile. Pure functions.
 */
import type { Fix, SegmentEndReason } from '../domain/types';
import { breakSegment, initialMetrics, step } from '../metrics/engine';

export type FitSegment = { startedAt: number; endedAt: number | null; endReason: SegmentEndReason | null; points: Fix[] };
export type FitTotals = {
  distanceM: number;
  movingMs: number;
  avgSpeedMps: number | null;
  maxSpeedMps: number | null;
  climbM: number | null;
  descentM: number | null;
  kcal: number | null;
};

/** FIT base types: [type byte, size, "no value" marker]. */
const T = {
  enum: [0x00, 1, 0xff],
  uint8: [0x02, 1, 0xff],
  uint16: [0x84, 2, 0xffff],
  sint32: [0x85, 4, 0x7fffffff],
  uint32: [0x86, 4, 0xffffffff],
  uint32z: [0x8c, 4, 0],
} as const;
type Field = readonly [num: number, type: keyof typeof T];

const TIME: Field = [253, 'uint32'];
const MESSAGES = {
  fileId: { global: 0, fields: [[0, 'enum'], [1, 'uint16'], [2, 'uint16'], [3, 'uint32z'], [4, 'uint32']] },
  // time, event, event type
  event: { global: 21, fields: [TIME, [0, 'enum'], [1, 'enum']] },
  // time, lat, lon, altitude, distance, speed, accuracy
  record: { global: 20, fields: [TIME, [0, 'sint32'], [1, 'sint32'], [2, 'uint16'], [5, 'uint32'], [6, 'uint16'], [31, 'uint8']] },
  // time, index, event, event type, start, start lat/lon, end lat/lon, elapsed, timer, distance,
  // calories, avg speed, max speed, climb, descent, trigger, sport, moving time
  lap: {
    global: 19,
    fields: [
      TIME, [254, 'uint16'], [0, 'enum'], [1, 'enum'], [2, 'uint32'], [3, 'sint32'], [4, 'sint32'], [5, 'sint32'], [6, 'sint32'],
      [7, 'uint32'], [8, 'uint32'], [9, 'uint32'], [11, 'uint16'], [13, 'uint16'], [14, 'uint16'], [21, 'uint16'], [22, 'uint16'],
      [24, 'enum'], [25, 'enum'], [52, 'uint32'],
    ],
  },
  // time, index, event, event type, start, start lat/lon, sport, sub sport, elapsed, timer, distance,
  // calories, avg speed, max speed, climb, descent, first lap, laps, trigger, moving time
  session: {
    global: 18,
    fields: [
      TIME, [254, 'uint16'], [0, 'enum'], [1, 'enum'], [2, 'uint32'], [3, 'sint32'], [4, 'sint32'], [5, 'enum'], [6, 'enum'],
      [7, 'uint32'], [8, 'uint32'], [9, 'uint32'], [11, 'uint16'], [14, 'uint16'], [15, 'uint16'], [22, 'uint16'], [23, 'uint16'],
      [25, 'uint16'], [26, 'uint16'], [28, 'enum'], [59, 'uint32'],
    ],
  },
  // time, timer, sessions, type, event, event type, local time
  activity: { global: 34, fields: [TIME, [0, 'uint32'], [1, 'uint16'], [2, 'enum'], [3, 'enum'], [4, 'enum'], [5, 'uint32']] },
} satisfies Record<string, { global: number; fields: Field[] }>;
type Message = keyof typeof MESSAGES;

const EVENT = { timer: 0, session: 8, lap: 9, activity: 26 };
const START = 0;
const STOP = 1;
const STOP_ALL = 4;
const CYCLING = 2;

/** FIT counts seconds from 1989-12-31 00:00 UTC. */
const FIT_EPOCH_S = 631_065_600;
const fitTime = (ms: number) => Math.floor(ms / 1000) - FIT_EPOCH_S;
const semicircles = (deg: number) => Math.round((deg * 2 ** 31) / 180);
const scaled = (v: number | null, scale: number, offset = 0) =>
  v === null || !Number.isFinite(v) ? null : Math.round((v + offset) * scale);

export function fitCrc(bytes: ArrayLike<number>, end = bytes.length): number {
  let crc = 0;
  for (let i = 0; i < end; i++) {
    crc ^= bytes[i];
    for (let b = 0; b < 8; b++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1;
  }
  return crc;
}

function writer() {
  const out: number[] = [];
  const local = new Map<Message, number>();
  const put = (v: number, size: number) => {
    for (let i = 0; i < size; i++) out.push(Math.floor(v / 256 ** i) & 0xff);
  };
  return {
    out,
    put,
    add(name: Message, values: (number | null)[]) {
      const { global, fields } = MESSAGES[name];
      let n = local.get(name);
      if (n === undefined) {
        n = local.size;
        local.set(name, n);
        out.push(0x40 | n, 0, 0);
        put(global, 2);
        out.push(fields.length);
        for (const [num, type] of fields) out.push(num, T[type][1], T[type][0]);
      }
      out.push(n);
      fields.forEach(([, type], i) => {
        const [, size, none] = T[type];
        const v = values[i];
        const min = type === 'sint32' ? -(2 ** 31) : 0;
        const max = type === 'uint32z' ? 2 ** 32 : none;
        put(v === null || v === undefined || v < min || v >= max ? none : v, size);
      });
    },
  };
}

/**
 * Pauses become timer stop/start events. A GPS gap is not a pause: the timer keeps running,
 * there are just no records (and, as in the app, no distance) for that stretch.
 */
export function buildFit(startedAt: number, endedAt: number | null, segments: FitSegment[], totals: FitTotals): Uint8Array {
  const w = writer();
  const start = fitTime(startedAt);
  w.add('fileId', [4, 255, 0, start > 0 ? start : 1, start]); // activity, "development" manufacturer

  let m = initialMetrics();
  let now = start; // never goes back
  let running = false;
  let ranFrom = start;
  let timerS = 0;
  let lastRecord = -1;
  let first: Fix | null = null;
  let last: Fix | null = null;
  const stop = (at: number, type: number) => {
    now = Math.max(now, at);
    timerS += now - ranFrom;
    running = false;
    w.add('event', [now, EVENT.timer, type]);
  };

  segments.forEach((seg, i) => {
    if (!running) {
      now = Math.max(now, fitTime(seg.startedAt));
      ranFrom = now;
      running = true;
      w.add('event', [now, EVENT.timer, START]);
    }
    m = breakSegment(m);
    for (const p of seg.points) {
      // Replaying the saved points gives the same running distance the ride screen showed.
      m = step(m, { ...p, accuracy: p.accuracy ?? 0 }).state;
      const t = fitTime(p.ts);
      if (t < now || t === lastRecord) continue; // FIT has whole seconds
      now = lastRecord = t;
      first ??= p;
      last = p;
      w.add('record', [
        t, semicircles(p.lat), semicircles(p.lon), scaled(p.altitude, 5, 500), scaled(m.distanceM, 100),
        scaled(m.currentSpeedMps, 1000), scaled(p.accuracy, 1),
      ]);
    }
    if (seg.endReason === 'PAUSE' && i < segments.length - 1) stop(fitTime(seg.endedAt ?? startedAt), STOP_ALL);
  });
  if (running) {
    // The ride ended here; a ride finished while paused already stopped at that pause.
    const tail = segments[segments.length - 1];
    stop(fitTime((tail.endReason === 'PAUSE' ? tail.endedAt : endedAt) ?? tail.endedAt ?? startedAt), STOP_ALL);
  }

  const end = Math.max(now, endedAt === null ? 0 : fitTime(endedAt));
  const pos = (p: Fix | null) => [p && semicircles(p.lat), p && semicircles(p.lon)];
  const elapsedMs = (end - start) * 1000;
  const timerMs = timerS * 1000;
  const distance = scaled(totals.distanceM, 100);
  const numbers = [
    scaled(totals.kcal, 1), scaled(totals.avgSpeedMps, 1000), scaled(totals.maxSpeedMps, 1000),
    scaled(totals.climbM, 1), scaled(totals.descentM, 1),
  ];
  const moving = Math.min(Math.round(totals.movingMs), timerMs);
  w.add('lap', [end, 0, EVENT.lap, STOP, start, ...pos(first), ...pos(last), elapsedMs, timerMs, distance, ...numbers, 7, CYCLING, moving]);
  w.add('session', [end, 0, EVENT.session, STOP, start, ...pos(first), CYCLING, 0, elapsedMs, timerMs, distance, ...numbers, 0, 1, 0, moving]);
  const zoneS = -new Date(endedAt ?? startedAt).getTimezoneOffset() * 60;
  w.add('activity', [end, timerMs, 1, 0, EVENT.activity, STOP, end + zoneS]);

  const h = writer();
  h.out.push(14, 0x20); // header size, protocol 2.0
  h.put(21_223, 2); // profile version
  h.put(w.out.length, 4);
  h.out.push(0x2e, 0x46, 0x49, 0x54); // ".FIT"
  h.put(fitCrc(h.out), 2);
  const file = new Uint8Array(h.out.length + w.out.length + 2);
  file.set(h.out);
  file.set(w.out, h.out.length);
  const crc = fitCrc(file, file.length - 2);
  file[file.length - 2] = crc & 0xff;
  file[file.length - 1] = crc >> 8;
  return file;
}
