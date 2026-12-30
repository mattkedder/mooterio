/**
 * Two simple numbers about the rider.
 * Body: the usual body mass index (BMI, "IMT" in Indonesian) from height and weight.
 * Riding: a 0–100 rider score from the rides of the last four weeks, the same idea for cycling.
 */
import { counts } from '../metrics/progress';
import { t } from '../i18n';

export const HEIGHT_MIN = 100;
export const HEIGHT_MAX = 250;

/** Body mass index, one decimal. null when either number is missing. */
export function bmi(weightKg: number | null, heightCm: number | null): number | null {
  if (!weightKg || !heightCm) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

/** WHO adult ranges. A rough guide: it cannot tell muscle from fat. */
export function bmiLabel(v: number): string {
  if (v < 18.5) return t('Below range');
  if (v < 25) return t('Healthy range');
  if (v < 30) return t('Above range');
  return t('Well above range');
}

const DAY = 86_400_000;
const WEEKS = 4;
/** What earns full marks: 150 km a week, 4 rides a week, a 60 km longest ride. */
const FULL = { weekKm: 150, ridesPerWeek: 4, longKm: 60 };

export type RiderScore = { score: number; label: string; weekKm: number; ridesPerWeek: number; longKm: number };

/**
 * How much someone rides lately, as one number: distance (40 points), how often (30) and the longest ride (30).
 * Speed is left out on purpose: a slow day on rough trails is not a weaker ride than a fast one on tarmac.
 */
export function riderScore(rides: { startedAt: number; distanceM: number }[], now: number): RiderScore {
  const recent = counts(rides).filter((r) => r.startedAt > now - WEEKS * 7 * DAY && r.startedAt <= now);
  const weekKm = recent.reduce((s, r) => s + r.distanceM, 0) / 1000 / WEEKS;
  const ridesPerWeek = recent.length / WEEKS;
  const longKm = recent.reduce((m, r) => Math.max(m, r.distanceM), 0) / 1000;
  const part = (v: number, full: number, points: number) => Math.min(1, v / full) * points;
  const score = Math.round(part(weekKm, FULL.weekKm, 40) + part(ridesPerWeek, FULL.ridesPerWeek, 30) + part(longKm, FULL.longKm, 30));
  return { score, label: riderLabel(score), weekKm, ridesPerWeek, longKm };
}

export function riderLabel(score: number): string {
  if (score < 10) return t('Getting started');
  if (score < 35) return t('Casual rider');
  if (score < 60) return t('Active rider');
  if (score < 80) return t('Strong rider');
  return t('Very strong rider');
}
