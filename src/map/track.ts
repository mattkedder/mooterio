/** Turns recorded GPS segments into map data. Pure functions (no native code). */

type Point = { lat: number; lon: number };

const R = 6_371_000;
const toRad = (d: number) => (d * Math.PI) / 180;

function metres(a: Point, b: Point): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Drops points closer than `minM` to the last kept one (keeps the last point), so long rides stay light. */
export function thin<T extends Point>(points: T[], minM = 5): T[] {
  if (points.length <= 2) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    if (metres(out[out.length - 1], points[i]) >= minM) out.push(points[i]);
  }
  out.push(points[points.length - 1]);
  return out;
}

/** One line per segment (GPS gaps stay gaps). Segments with < 2 points are skipped. */
export function trackGeoJSON(segments: Point[][]): GeoJSON.FeatureCollection<GeoJSON.MultiLineString> {
  const lines = segments.filter((p) => p.length >= 2).map((p) => thin(p).map((q) => [q.lon, q.lat]));
  return {
    type: 'FeatureCollection',
    features: lines.length ? [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } }] : [],
  };
}

/** Start and end markers of the whole ride. */
export function endpointsGeoJSON(segments: Point[][]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const all = segments.flat();
  if (!all.length) return { type: 'FeatureCollection', features: [] };
  const pt = (p: Point, kind: 'start' | 'end'): GeoJSON.Feature<GeoJSON.Point> => ({
    type: 'Feature',
    properties: { kind },
    geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
  });
  return { type: 'FeatureCollection', features: [pt(all[0], 'start'), pt(all[all.length - 1], 'end')] };
}

/** [west, south, east, north] around all points, or null when there are none. */
export function trackBounds(segments: Point[][]): [number, number, number, number] | null {
  const all = segments.flat();
  if (!all.length) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of all) {
    w = Math.min(w, p.lon); e = Math.max(e, p.lon);
    s = Math.min(s, p.lat); n = Math.max(n, p.lat);
  }
  // A single spot (or a very short ride) would zoom in absurdly far: keep at least ~300 m across.
  const minDeg = 0.0015;
  if (e - w < minDeg) { const c = (e + w) / 2; w = c - minDeg / 2; e = c + minDeg / 2; }
  if (n - s < minDeg) { const c = (n + s) / 2; s = c - minDeg / 2; n = c + minDeg / 2; }
  return [w, s, e, n];
}

/**
 * Projects segments into a w×h box (with padding), keeping the true shape
 * (longitude scaled by cos(latitude)) and centring it. Returns one SVG path per segment
 * plus the start and end points, or null when there is no drawable track.
 */
export function trackSvg(
  segments: Point[][],
  w: number,
  h: number,
  pad = 0
): { paths: string[]; start: [number, number]; end: [number, number] } | null {
  const segs = segments.filter((p) => p.length >= 2).map((p) => thin(p, 10));
  if (!segs.length) return null;
  const all = segs.flat();
  const lat0 = all.reduce((a, p) => a + p.lat, 0) / all.length;
  const kx = Math.cos(toRad(lat0));
  const xs = all.map((p) => p.lon * kx);
  const ys = all.map((p) => p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 1e-6), spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY);
  const offX = (w - spanX * scale) / 2, offY = (h - spanY * scale) / 2;
  const xy = (p: Point): [number, number] => [
    Math.round((offX + (p.lon * kx - minX) * scale) * 10) / 10,
    Math.round((offY + (maxY - p.lat) * scale) * 10) / 10,
  ];
  const paths = segs.map((seg) => seg.map((p, i) => `${i ? 'L' : 'M'}${xy(p).join(' ')}`).join(''));
  const last = segs[segs.length - 1];
  return { paths, start: xy(segs[0][0]), end: xy(last[last.length - 1]) };
}
