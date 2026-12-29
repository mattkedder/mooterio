/** Where the yearly plan is kept (on this phone, like everything else). */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import { getActiveRide, listSavedRides } from '../db/rides';
import { setGoalM } from '../settings/store';
import { showDialog } from '../ui/Dialog';
import { planYear, type Plan } from './plan';

const KEY = 'plan.v1';

function read(): Plan | null {
  try {
    return JSON.parse(Storage.getItemSync(KEY) ?? 'null');
  } catch {
    return null;
  }
}

let plan = read();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const getPlan = () => plan;
export const usePlan = () => useSyncExternalStore(subscribe, getPlan);

/** Saves the plan. Its weekly distance becomes the weekly goal, so both always agree. */
export function savePlan(next: Plan) {
  plan = next;
  Storage.setItemSync(KEY, JSON.stringify(next));
  setGoalM(next.weekM);
  listeners.forEach((l) => l());
}

/**
 * Whether to open the plan questions at app start: nobody has answered them yet.
 * Not in the middle of a ride (the rider wants the ride screen) or in the screenshot build.
 */
export function shouldAskForPlan(): boolean {
  return plan === null && getActiveRide() === null && process.env.EXPO_PUBLIC_DEMO !== '1';
}

/**
 * At app start, while there is no goal yet. A new rider goes straight to the questions.
 * Someone who already rides gets a popup inviting them, each time the app opens, until they have a goal.
 */
export function askForPlan() {
  if (!shouldAskForPlan()) return;
  if (listSavedRides().length === 0) {
    router.push('/plan');
    return;
  }
  showDialog(
    `Set your ${planYear(Date.now())} goal`,
    'Answer 4 quick questions and get a goal that fits how you ride. It takes less than a minute.',
    [{ text: 'Later', style: 'cancel' }, { text: 'Set my goal', onPress: () => router.push('/plan?from=popup') }]
  );
}
