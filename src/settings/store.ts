import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState } from 'react';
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

export function useWeightKg(): [number | null, (kg: number | null) => void] {
  const [kg, setState] = useState<number | null>(getWeightKg);
  const set = useCallback((v: number | null) => {
    if (v === null) Storage.removeItemSync(WEIGHT_KEY);
    else Storage.setItemSync(WEIGHT_KEY, String(v));
    setState(v);
  }, []);
  return [kg, set];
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
