import Storage from 'expo-sqlite/kv-store';
import { finishRideAt, getActiveRide, lastPauseAt, type Ride } from '../db/rides';
import type { MetricsState } from '../metrics/engine';

/**
 * Handles a ride that was cut off: the app was killed or the phone died.
 *
 * GPS points that arrive after the app comes back are still recorded, so nothing is lost
 * if the rider just keeps going. What we remember is where the ride stood when it was cut
 * off, so "Finish & save" can put it back to exactly that moment.
 */

const KEY = 'interruptedRide';
/** Shorter breaks than this continue without asking. */
export const ASK_AFTER_MS = 5 * 60_000;
/** Once the ride has moved on this far, the rider has clearly continued: stop asking. */
export const MOVED_ON_M = 200;
/** No GPS point for this long while recording: tell the rider. */
export const STALLED_MS = 60_000;

export type Interruption = { rideId: number; lastAt: number; metrics: MetricsState };

/** When the last GPS point arrived (used or not). Rides saved by older versions only have the last used one. */
export function lastSignalAt(ride: Ride): number {
  return ride.metrics.lastFixAt ?? ride.metrics.last?.ts ?? ride.startedAt;
}

export function isStalled(ride: Ride, now: number): boolean {
  return ride.state === 'RECORDING' && now - lastSignalAt(ride) > STALLED_MS;
}

function read(): Interruption | null {
  try {
    return JSON.parse(Storage.getItemSync(KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** Call once when the app process starts, before any new GPS point is stored. */
export function noteInterruption(now = Date.now()) {
  const ride = getActiveRide();
  if (!ride) return clearInterruption();
  if (ride.state !== 'RECORDING') return;
  if (pendingInterruption(ride)) return; // cut off again before the rider answered: keep the first moment
  const lastAt = lastSignalAt(ride);
  if (now - lastAt < ASK_AFTER_MS) return;
  Storage.setItemSync(KEY, JSON.stringify({ rideId: ride.id, lastAt, metrics: ride.metrics } satisfies Interruption));
}

export function pendingInterruption(ride: Ride | null): Interruption | null {
  if (!ride || ride.state !== 'RECORDING') return null;
  const i = read();
  if (!i || i.rideId !== ride.id) return null;
  return ride.distanceM - i.metrics.distanceM > MOVED_ON_M ? null : i;
}

export function clearInterruption() {
  Storage.removeItemSync(KEY);
}

/** Saves the active ride with the time it really ended. */
export function saveActiveRide(ride: Ride, now = Date.now()) {
  const i = pendingInterruption(ride);
  if (i) {
    finishRideAt(ride, i.lastAt, i.metrics);
  } else if (ride.state === 'PAUSED') {
    finishRideAt(ride, lastPauseAt(ride.id) ?? now);
  } else {
    const last = lastSignalAt(ride);
    finishRideAt(ride, now - last > ASK_AFTER_MS ? last : now);
  }
  clearInterruption();
}
