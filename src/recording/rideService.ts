import { AppState, PermissionsAndroid, Platform } from 'react-native';
import * as Location from 'expo-location';
import {
  createRide,
  deleteRide,
  getActiveRide,
  pauseRide as dbPause,
  resumeRide as dbResume,
} from '../db/rides';
import { breakSegment } from '../metrics/engine';
import { clearInterruption, isStalled, saveActiveRide } from './interruption';
import { LOCATION_TASK } from './task';
import { t } from '../i18n';

export type PermissionResult = 'granted' | 'denied' | 'blocked' | 'services-off';

/** Asks for location (and, on Android 13+, notification) permission. */
export async function ensurePermissions(): Promise<PermissionResult> {
  if (!(await Location.hasServicesEnabledAsync())) {
    try {
      await Location.enableNetworkProviderAsync();
    } catch {
      return 'services-off';
    }
  }
  const current = await Location.getForegroundPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    if (!current.canAskAgain) return 'blocked';
    const asked = await Location.requestForegroundPermissionsAsync();
    status = asked.status;
    if (status !== 'granted') return asked.canAskAgain ? 'denied' : 'blocked';
  }
  // Without this the recording notification is hidden on Android 13+. Recording works either way.
  if (Platform.OS === 'android' && Platform.Version >= 33) {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => undefined);
  }
  return 'granted';
}

/**
 * How long GPS points are collected before they are saved while nobody is looking.
 * Well under STALLED_MS, so a batch never looks like a lost signal; at most this much
 * of a ride is lost if Android kills the app.
 */
export const BACKGROUND_BATCH_MS = 10_000;

/** Recording was (re)started by us since this process began. Expo's own restore is not enough, see below. */
let started = false;
let lastTry = 0;

async function startUpdates() {
  lastTry = Date.now();
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 1000,
    distanceInterval: 0,
    // Screen off or app in the background: hand over the points in batches. Every point is
    // still recorded, but the phone runs our code and writes to storage once per batch
    // instead of every second. With the ride screen open, points arrive right away as before.
    deferredUpdatesInterval: BACKGROUND_BATCH_MS,
    foregroundService: {
      notificationTitle: t('Mooterio is recording your ride'),
      notificationBody: t('Tap to open the ride screen'),
      notificationColor: '#C6F65A',
      killServiceOnDestroy: false,
    },
  });
  started = true;
}

/**
 * Keeps an active ride recording; called regularly while the app is open.
 * After the app was killed or the phone restarted, Expo restores the location task too early
 * to start its foreground service: points arrive while the app is open, but stop once the
 * screen is off. Starting it again (safe when already running) brings the service back.
 */
export async function ensureRecording() {
  const ride = getActiveRide();
  if (!ride || AppState.currentState !== 'active') return;
  const now = Date.now();
  if (started && !isStalled(ride, now)) return;
  if (now - lastTry < (started ? 60_000 : 5_000)) return;
  await startUpdates().catch(() => undefined); // e.g. permission gone: shown as "Recording stopped"
}

async function stopUpdates() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
  started = false;
}

export async function isRecordingServiceRunning(): Promise<boolean> {
  return started && (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false));
}

/** Starts a ride. Call only after ensurePermissions() returned 'granted'. */
export async function startRide(): Promise<number> {
  const existing = getActiveRide();
  if (existing) {
    await startUpdates();
    return existing.id;
  }
  const id = createRide(Date.now());
  try {
    await startUpdates();
  } catch (e) {
    deleteRide(id); // nothing was recorded yet
    throw e;
  }
  return id;
}

export function pauseRide() {
  const ride = getActiveRide();
  if (!ride || ride.state !== 'RECORDING') return;
  // The service keeps running so resume is instant and the GPS stays warm.
  dbPause(ride, Date.now(), breakSegment(ride.metrics));
}

export async function resumeRide() {
  const ride = getActiveRide();
  if (!ride) return;
  const now = Date.now();
  if (ride.state === 'PAUSED') dbResume(ride, now, { ...breakSegment(ride.metrics), lastFixAt: now });
  clearInterruption();
  await startUpdates(); // also restarts recording after Android killed the service
}

/** Stops recording and saves the ride. Returns its id. */
export async function finishRide(): Promise<number | null> {
  await stopUpdates();
  const ride = getActiveRide();
  if (!ride) return null;
  saveActiveRide(ride);
  return ride.id;
}
