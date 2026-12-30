/** Where the yearly plan is kept (on this phone, like everything else). */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import { getActiveRide, listSavedRides } from '../db/rides';
import { setGoalM } from '../settings/store';
import { showDialog } from '../ui/Dialog';
import { isCurrent, planYear, type Plan } from './plan';
import { t } from '../i18n';

const KEY = 'plan.v1';

/** The year riders were last asked about, so they are asked once and not at every start. */
const ASKED_KEY = 'plan.asked';

function read(): Plan | null {
  try {
    const p = JSON.parse(Storage.getItemSync(KEY) ?? 'null') as Plan | null;
    return p && Number.isFinite(p.year) && p.yearM > 0 && p.weekM > 0 && p.answers ? p : null;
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

/** Reads the plan again after a backup was restored. */
export function reloadPlan() {
  plan = read();
  listeners.forEach((l) => l());
}

/** Saves the plan, and makes its weekly distance the weekly goal unless the rider keeps their own. */
export function savePlan(next: Plan, setWeekly = true) {
  plan = next;
  Storage.setItemSync(KEY, JSON.stringify(next));
  if (setWeekly) setGoalM(next.weekM);
  listeners.forEach((l) => l());
}

/**
 * Whether to bring up the goal at app start: there is none for now, and the rider was not asked about this year yet.
 * Not in the middle of a ride (the rider wants the ride screen) or in the screenshot build.
 */
export function shouldAskForPlan(now = Date.now()): boolean {
  if (plan && isCurrent(plan, now)) return false;
  if (Number(Storage.getItemSync(ASKED_KEY)) === planYear(now)) return false;
  return getActiveRide() === null && process.env.EXPO_PUBLIC_DEMO !== '1';
}

/**
 * At app start, once a year. A new rider sees the questions (and can leave them for later);
 * someone who already rides gets a popup. After that the card on Home is the way in.
 */
export function askForPlan() {
  if (!shouldAskForPlan()) return;
  Storage.setItemSync(ASKED_KEY, String(planYear(Date.now())));
  if (listSavedRides().length === 0) {
    router.push('/plan');
    return;
  }
  showDialog(
    t('Set your {year} goal', { year: planYear(Date.now()) }),
    t('Answer 4 quick questions and get a goal that fits how you ride. It takes less than a minute.'),
    [{ text: t('Later'), style: 'cancel' }, { text: t('Set my goal'), onPress: () => router.push('/plan?from=popup') }]
  );
}
