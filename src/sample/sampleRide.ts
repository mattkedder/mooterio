/**
 * One example ride for people who have not recorded anything yet. It lives only in code,
 * never in the database, so stats, records, XP, badges and backups cannot include it.
 */
import type { Ride } from '../db/rides';
import type { Fix } from '../domain/types';
import { initialMetrics } from '../metrics/engine';
import data from './ride.json';

/** Used in place of a ride id: /summary/sample */
export const SAMPLE_ID = 'sample';

const MOVING_MS = 71 * 60_000 + 24_000;
const STOPPED_MS = 9 * 60_000;
const points = data.points as [number, number, number][];

export const SAMPLE_RIDE: Ride = {
  id: 0,
  title: 'Gunung Sindur loop',
  state: 'SAVED',
  startedAt: 0,
  endedAt: MOVING_MS + STOPPED_MS,
  currentSegmentId: null,
  metrics: initialMetrics(),
  distanceM: data.distanceM,
  movingMs: MOVING_MS,
  maxSpeedMps: 9.6,
  gapCount: 0,
};

export const SAMPLE_TRACK: Fix[][] = [
  points.map(([lat, lon, altitude], i) => ({
    ts: Math.round((i / (points.length - 1)) * MOVING_MS),
    lat,
    lon,
    accuracy: 5,
    speed: data.distanceM / (MOVING_MS / 1000),
    altitude,
  })),
];
