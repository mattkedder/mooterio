/** Elevation profile and climb from points with altitude. Pure functions. */
import { findClimbs, gradeAt, gradeBreakdown, withGrade } from './climbs';

export type AltPoint = { lat: number; lon: number; ele?: number | null; altitude?: number | null };
export type ProfilePoint = { distM: number; eleM: number };
export type ElevationSummary = { gainM: number; lossM: number; minM: number; maxM: number };

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;
function metres(a: AltPoint, b: AltPoint) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const eleOf = (p: AltPoint) => {
  const v = p.ele ?? p.altitude;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Distance along all segments vs elevation; points without elevation are skipped (distance still counts). */
export function rawProfile(segments: AltPoint[][]): ProfilePoint[] {
  const out: ProfilePoint[] = [];
  let dist = 0;
  let prev: AltPoint | null = null;
  for (const seg of segments) {
    for (const p of seg) {
      if (prev) dist += metres(prev, p);
      prev = p;
      const e = eleOf(p);
      if (e !== null) out.push({ distM: dist, eleM: e });
    }
  }
  return out;
}

/** Moving average over ±windowM metres (GPS altitude is noisy; map data much less). */
export function smooth(profile: ProfilePoint[], windowM: number): ProfilePoint[] {
  if (windowM <= 0 || profile.length < 3) return profile;
  const out: ProfilePoint[] = [];
  let lo = 0, hi = 0, sum = 0;
  for (let i = 0; i < profile.length; i++) {
    const d = profile[i].distM;
    while (hi < profile.length && profile[hi].distM <= d + windowM) sum += profile[hi++].eleM;
    while (profile[lo].distM < d - windowM) sum -= profile[lo++].eleM;
    out.push({ distM: d, eleM: sum / (hi - lo) });
  }
  return out;
}

/** Climb and descent, counting only changes of at least `thresholdM` (hysteresis). */
export function summarize(profile: ProfilePoint[], thresholdM: number): ElevationSummary | null {
  if (profile.length < 2) return null;
  let gain = 0, loss = 0;
  let ref = profile[0].eleM;
  let min = Infinity, max = -Infinity;
  for (const { eleM: e } of profile) {
    min = Math.min(min, e);
    max = Math.max(max, e);
    if (e - ref >= thresholdM) { gain += e - ref; ref = e; }
    else if (ref - e >= thresholdM) { loss += ref - e; ref = e; }
  }
  return { gainM: gain, lossM: loss, minM: min, maxM: max };
}

/** At most `n` points, averaged per distance bucket, for drawing. */
export function downsample(profile: ProfilePoint[], n = 120): ProfilePoint[] {
  if (profile.length <= n) return profile;
  const total = profile[profile.length - 1].distM || 1;
  const out: ProfilePoint[] = [];
  let i = 0;
  for (let b = 0; b < n; b++) {
    const end = ((b + 1) / n) * total;
    let s = 0, c = 0, dSum = 0;
    while (i < profile.length && (profile[i].distM <= end || b === n - 1)) {
      s += profile[i].eleM; dSum += profile[i].distM; c++; i++;
    }
    if (c) out.push({ distM: dSum / c, eleM: s / c });
  }
  return out;
}

/**
 * Running median over ±windowM metres. Removes short GPS altitude dips and spikes
 * (a few hundred metres long) that a moving average would only flatten.
 */
export function medianFilter(profile: ProfilePoint[], windowM: number): ProfilePoint[] {
  if (windowM <= 0 || profile.length < 3) return profile;
  let lo = 0;
  let hi = 0;
  return profile.map((p) => {
    while (profile[lo].distM < p.distM - windowM) lo++;
    while (hi < profile.length && profile[hi].distM <= p.distM + windowM) hi++;
    const v = profile.slice(lo, hi).map((q) => q.eleM).sort((a, b) => a - b);
    const m = v.length >> 1;
    return { distM: p.distM, eleM: v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2 };
  });
}

/**
 * One averaged point per `stepM` of distance. Long stops record thousands of fixes at the
 * same distance; collapsing them keeps the filters fast and stops a stop from outvoting the road.
 */
export function resample(profile: ProfilePoint[], stepM: number): ProfilePoint[] {
  const out: ProfilePoint[] = [];
  let bucket = -1, sum = 0, dSum = 0, n = 0;
  const flush = () => n && out.push({ distM: dSum / n, eleM: sum / n });
  for (const p of profile) {
    const b = Math.floor(p.distM / stepM);
    if (b !== bucket) {
      flush();
      bucket = b; sum = 0; dSum = 0; n = 0;
    }
    sum += p.eleM; dSum += p.distM; n++;
  }
  flush();
  return out;
}

export type ElevationKind = 'gps' | 'map';

/** Ready-to-show elevation: GPS altitude gets more smoothing and a larger threshold. */
export function elevationOf(segments: AltPoint[][], kind: ElevationKind) {
  const raw = rawProfile(segments);
  // Fewer than 2 heights or under 100 m covered: nothing worth showing.
  if (raw.length < 2 || raw[raw.length - 1].distM - raw[0].distM < 100) return null;
  // GPS: median first (kills short altitude glitches), then a moving average for the chart.
  // Map heights (BRouter/SRTM) are coarse 1 m steps with bridge and tree spikes: filter them too,
  // or every wobble counts as climb (a flat 60 km loop showed 443 m instead of ~140 m).
  const profile =
    kind === 'gps'
      ? smooth(medianFilter(resample(raw, 10), 300), 60)
      : smooth(medianFilter(resample(raw, 20), 200), 60);
  const summary = summarize(profile, kind === 'gps' ? 5 : 4);
  if (!summary) return null;
  // Gradient over 100 m: shorter is mostly GPS noise, longer hides short steep ramps.
  const graded = withGrade(profile, 100);
  const chart = downsample(profile, 200).map((q) => ({ ...q, grade: gradeAt(graded, q.distM) }));
  return {
    summary,
    profile: downsample(profile),
    chart,
    climbs: findClimbs(graded),
    breakdown: gradeBreakdown(graded),
  };
}

export type Elevation = NonNullable<ReturnType<typeof elevationOf>>;
