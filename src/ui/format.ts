import type { Units } from '../domain/types';
import { dateLocale, t } from '../i18n';

const MPS_TO_KMH = 3.6;
const MPS_TO_MPH = 2.2369363;
const M_PER_MI = 1609.344;

export const speedUnit = (u: Units) => (u === 'metric' ? 'km/h' : 'mph');
export const distanceUnit = (u: Units) => (u === 'metric' ? 'km' : 'mi');

export function speedValue(mps: number | null, u: Units): string {
  if (mps === null || !Number.isFinite(mps)) return '—';
  return (mps * (u === 'metric' ? MPS_TO_KMH : MPS_TO_MPH)).toFixed(1);
}

export function distanceValue(m: number, u: Units): string {
  return (u === 'metric' ? m / 1000 : m / M_PER_MI).toFixed(2);
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function rideDate(ts: number): string {
  return new Date(ts).toLocaleString(dateLocale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export type GpsQuality = 'searching' | 'good' | 'fair' | 'weak';

export function gpsQuality(accuracyM: number | null): GpsQuality {
  if (accuracyM === null) return 'searching';
  if (accuracyM <= 10) return 'good';
  if (accuracyM <= 25) return 'fair';
  return 'weak';
}

/** Short distance for directions: "250 m", "1.2 km" / "300 ft", "0.4 mi". */
export function shortDistance(m: number, u: Units): string {
  if (u === 'metric') return m < 1000 ? `${Math.max(0, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
  const ft = m * 3.28084;
  return ft < 1000 ? `${Math.max(0, Math.round(ft / 50) * 50)} ft` : `${(m / M_PER_MI).toFixed(1)} mi`;
}

/** Elevation in m or ft, no decimals. */
export function elevation(m: number, u: Units): string {
  return u === 'metric' ? `${Math.round(m)} m` : `${Math.round(m * 3.28084)} ft`;
}
export const elevationUnit = (u: Units) => (u === 'metric' ? 'm' : 'ft');
export function elevationValue(m: number, u: Units): string {
  return String(Math.round(u === 'metric' ? m : m * 3.28084));
}

/** 14:05 */
export function clock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "at 14:05" today, otherwise "21 Dec at 14:05". */
export function sinceText(ts: number, now: number): string {
  const d = new Date(ts);
  if (d.toDateString() === new Date(now).toDateString()) return t('at {time}', { time: clock(ts) });
  return t('{date} at {time}', { date: shortDate(ts), time: clock(ts) });
}

/** 21 Dec */
export function shortDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${d.toLocaleString(dateLocale(), { month: 'short' })}`;
}
