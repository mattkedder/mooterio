/**
 * Remembers that a map is open, so a run that dies with it can be recognised on the next start
 * (see report/lastRun.ts), and holds the "map on/off" setting that follows from it.
 */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import type { MapMark } from '../report/crash';

const OFF_KEY = 'map.off';
const MARK_KEY = 'map.open';

let on = Storage.getItemSync(OFF_KEY) !== '1';
const listeners = new Set<() => void>();

export const mapIsOn = () => on;

export function setMapOn(value: boolean) {
  on = value;
  if (value) Storage.removeItemSync(OFF_KEY);
  else Storage.setItemSync(OFF_KEY, '1');
  listeners.forEach((l) => l());
}

export const useMapOn = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  }, mapIsOn);

export const markMap = (mark: MapMark) => Storage.setItemSync(MARK_KEY, JSON.stringify(mark));
export const clearMapMark = () => Storage.removeItemSync(MARK_KEY);

/** The mark the previous run left behind, if it ended with a map on screen. */
export function takeMapMark(): MapMark | null {
  const v = Storage.getItemSync(MARK_KEY);
  if (v) clearMapMark();
  return v ? (JSON.parse(v) as MapMark) : null;
}
