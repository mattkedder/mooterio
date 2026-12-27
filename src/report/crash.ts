/** Decides whether the last run crashed, whether the map caused it, and writes the report. Pure functions. */
import type { NativeCrash } from './tombstone';

/** One entry of Android's exit history (Android 11+). */
export type Exit = { at: number; reason: number; status: number; description: string | null };
export type Crash = { at: number; kind: 'error' | 'native' | 'frozen' | 'unknown'; detail: string };

/** android.app.ApplicationExitInfo.REASON_* */
const CRASH = 4;
const CRASH_NATIVE = 5;
const ANR = 6;
const REASONS: Record<number, string> = {
  1: 'closed by itself', 2: 'stopped by a signal', 3: 'low memory', 4: 'crash', 5: 'native crash', 6: 'not responding',
  7: 'failed to start', 8: 'permission change', 9: 'used too many resources', 10: 'closed by the user',
  11: 'user stopped', 12: 'dependency stopped', 13: 'stopped by the system', 14: 'frozen by the system',
  15: 'package change', 16: 'app updated',
};
export const reasonText = (reason: number) => REASONS[reason] ?? `reason ${reason}`;

const DAY = 86_400_000;

/** The newest crash not seen before. Older than a week is not worth asking about. */
export function findCrash(exits: Exit[], lastError: string | null, seenAt: number, now: number): Crash | null {
  const fresh = (at: number) => at > seenAt && now - at < 7 * DAY;
  const [first, ...rest] = (lastError ?? '').split('\n');
  const errorAt = Number(first);
  const error: Crash | null =
    errorAt > 0 && fresh(errorAt) ? { at: errorAt, kind: 'error', detail: rest.join('\n').trim() } : null;
  const exit = exits.find((e) => (e.reason === CRASH || e.reason === CRASH_NATIVE || e.reason === ANR) && fresh(e.at));
  // Android's entry for the same crash comes a moment after our own, which has the details.
  if (!exit || (error && error.at > exit.at - 60_000)) return error && exit ? { ...error, at: Math.max(error.at, exit.at) } : error;
  return {
    at: exit.at,
    kind: exit.reason === CRASH_NATIVE ? 'native' : exit.reason === ANR ? 'frozen' : 'error',
    detail: exit.description ?? '',
  };
}

/** What the app noted about its map: when one was opened, and whether it had been running fine since. */
export type MapMark = { at: number; settled: boolean };

const MAP_CODE = /maplibre|mbgl|libGLES|libEGL|adreno|mali|vulkan|GLThread/i;

/**
 * Should the map stay off after this? Yes when the crash points at map or graphics code, or when the
 * app ended right while a map was opening. `exits` empty = Android 10 or older, where that is all we know.
 */
export function mapToBlame(mark: MapMark | null, crash: Crash | null, native: NativeCrash | null, exits: Exit[]): boolean {
  if (crash && MAP_CODE.test([crash.detail, native?.thread, native?.abort, ...(native?.frames ?? [])].join('\n'))) return true;
  if (!mark) return false;
  if (crash) return crash.at >= mark.at && (!mark.settled || crash.kind === 'native');
  return !mark.settled && exits.length === 0;
}

export type PhoneInfo = { brand: string; model: string; android: string; app: string };

/** Plain text, shown to the user before they send it. No rides, places or account details. */
export function reportText(phone: PhoneInfo, crash: Crash | null, native: NativeCrash | null, exits: Exit[], mapOff: boolean): string {
  const time = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const lines = [
    'Mooterio problem report',
    `App: ${phone.app}`,
    `Phone: ${phone.brand} ${phone.model}`,
    `Android: ${phone.android}`,
    `Map: ${mapOff ? 'off' : 'on'}`,
  ];
  if (crash) lines.push('', `Closed: ${time(crash.at)} (${crash.kind})`);
  if (native) {
    lines.push(`Signal: ${native.signal}`, `Thread: ${native.thread}`);
    if (native.abort) lines.push(`Message: ${native.abort}`);
    lines.push(...native.frames.map((f, i) => `  #${i} ${f}`));
  } else if (crash?.detail) lines.push(crash.detail.split('\n').slice(0, 25).join('\n'));
  if (exits.length) lines.push('', 'Last times the app closed:', ...exits.slice(0, 5).map((e) => `- ${time(e.at)}: ${reasonText(e.reason)}`));
  return lines.join('\n');
}
