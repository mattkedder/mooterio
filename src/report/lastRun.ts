/** Checks once per app start whether the previous run crashed. */
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import { mapIsOn, setMapOn, takeMapMark } from '../map/mapGuard';
import { findCrash, mapToBlame, reportText, type Crash, type Exit } from './crash';
import { phoneBrand } from './phone';
import { parseTombstone, type NativeCrash } from './tombstone';

const CrashInfo = requireOptionalNativeModule<{
  exits(): Exit[];
  nativeTrace(at: number): string | null;
  lastError(): string | null;
}>('CrashInfo');

const SEEN_KEY = 'crash.seenAt';
const SHOWN_KEY = 'crash.last';

type Saved = { crash: Crash; native: NativeCrash | null };

const exits = (): Exit[] => {
  try {
    return CrashInfo?.exits() ?? [];
  } catch {
    return [];
  }
};

export type LastRun = { crashed: boolean; mapTurnedOff: boolean };

/** Call before any map is shown. Switches the map off when it seems to have closed the app. */
export function checkLastRun(now = Date.now()): LastRun {
  const mark = takeMapMark();
  try {
    const history = exits();
    const crash = findCrash(history, CrashInfo?.lastError() ?? null, Number(Storage.getItemSync(SEEN_KEY)) || 0, now);
    let native: NativeCrash | null = null;
    if (crash) {
      const trace = crash.kind === 'native' ? CrashInfo?.nativeTrace(crash.at) : null;
      if (trace) native = parseTombstone(Uint8Array.from(atob(trace), (c) => c.charCodeAt(0)));
      Storage.setItemSync(SEEN_KEY, String(crash.at));
      Storage.setItemSync(SHOWN_KEY, JSON.stringify({ crash, native } satisfies Saved));
    }
    const mapTurnedOff = mapIsOn() && mapToBlame(mark, crash, native, history);
    if (mapTurnedOff) setMapOn(false);
    return { crashed: !!crash, mapTurnedOff };
  } catch (e) {
    console.warn('Could not check the last run', e);
    return { crashed: false, mapTurnedOff: false };
  }
}

/** Report on the last crash, or just the phone and app versions when there was none. */
export function currentReport(): string {
  const saved = Storage.getItemSync(SHOWN_KEY);
  const { crash, native } = saved ? (JSON.parse(saved) as Saved) : { crash: null, native: null };
  const model = Platform.OS === 'android' ? Platform.constants.Model : '';
  const release = Platform.OS === 'android' ? Platform.constants.Release : '';
  return reportText(
    { brand: phoneBrand(), model, android: `${release} (API ${Platform.Version})`, app: Constants.expoConfig?.version ?? '?' },
    crash,
    native,
    exits(),
    !mapIsOn()
  );
}
