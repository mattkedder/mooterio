import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState, useSyncExternalStore } from 'react';
import type { Units } from '../domain/types';

const UNITS_KEY = 'units';

export function getUnits(): Units {
  return Storage.getItemSync(UNITS_KEY) === 'imperial' ? 'imperial' : 'metric';
}

export function useUnits(): [Units, (u: Units) => void] {
  const [units, setState] = useState<Units>(getUnits);
  const set = useCallback((u: Units) => {
    Storage.setItemSync(UNITS_KEY, u);
    setState(u);
  }, []);
  return [units, set];
}

const WEIGHT_KEY = 'weightKg';

/** Body weight in kg, used only to estimate calories. null = not set. */
export function getWeightKg(): number | null {
  const v = Number(Storage.getItemSync(WEIGHT_KEY));
  return Number.isFinite(v) && v >= 20 && v <= 300 ? v : null;
}

export function saveWeightKg(kg: number | null) {
  if (kg === null) Storage.removeItemSync(WEIGHT_KEY);
  else Storage.setItemSync(WEIGHT_KEY, String(kg));
}

const HEIGHT_KEY = 'heightCm';

/** Body height in cm, used only for the body mass index. null = not set. */
export function getHeightCm(): number | null {
  const v = Number(Storage.getItemSync(HEIGHT_KEY));
  return Number.isFinite(v) && v >= 100 && v <= 250 ? v : null;
}

export function saveHeightCm(cm: number | null) {
  if (cm === null) Storage.removeItemSync(HEIGHT_KEY);
  else Storage.setItemSync(HEIGHT_KEY, String(cm));
}

export function useWeightKg(): [number | null, (kg: number | null) => void] {
  const [kg, setState] = useState<number | null>(getWeightKg);
  const set = useCallback((v: number | null) => {
    if (v === null) Storage.removeItemSync(WEIGHT_KEY);
    else Storage.setItemSync(WEIGHT_KEY, String(v));
    setState(v);
  }, []);
  return [kg, set];
}

/** An on/off setting shared by every screen that shows it (the ride screen and Settings both change these). */
function toggle(key: string, fallback: boolean) {
  const stored = Storage.getItemSync(key);
  let value = stored === null ? fallback : stored === '1';
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  const get = () => value;
  const set = (v: boolean) => {
    value = v;
    Storage.setItemSync(key, v ? '1' : '0');
    listeners.forEach((l) => l());
  };
  return { get, set, subscribe };
}

const rideMap = toggle('ride.map', true);

/** The live map on the ride screen. Off = numbers only: no map drawing and no map downloads while riding. */
export function useRideMap(): [boolean, (v: boolean) => void] {
  return [useSyncExternalStore(rideMap.subscribe, rideMap.get), rideMap.set];
}

const rideMapHint = toggle('ride.mapHint', true);

/** The tip next to the ride screen's map switch: shown until the rider uses the switch or closes the tip. */
export function useRideMapHint(): [boolean, (v: boolean) => void] {
  return [useSyncExternalStore(rideMapHint.subscribe, rideMapHint.get), rideMapHint.set];
}

const rideScreenOn = toggle('ride.screenOn', true);

/** Keep the screen on while the ride screen is open. Off = the phone may turn it off; the ride keeps recording. */
export function useRideScreenOn(): [boolean, (v: boolean) => void] {
  return [useSyncExternalStore(rideScreenOn.subscribe, rideScreenOn.get), rideScreenOn.set];
}

const GOAL_KEY = 'goal.weekM';

/** Weekly distance goal in metres, or null when not set. */
export function getGoalM(): number | null {
  const v = Number(Storage.getItemSync(GOAL_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function setGoalM(m: number | null) {
  if (m === null) Storage.removeItemSync(GOAL_KEY);
  else Storage.setItemSync(GOAL_KEY, String(m));
}
