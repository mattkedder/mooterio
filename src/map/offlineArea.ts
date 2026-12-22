/** Which map area to save for a route. Pure functions (no native code). */

type Point = { lat: number; lon: number };
/** [west, south, east, north] */
export type Bounds = [number, number, number, number];

/** Vector tiles stop at 14; closer zooms are drawn from the same tiles. */
export const MAX_ZOOM = 14;
/**
 * Tiles per download. OpenFreeMap allows 3,000 tiles and 50 MB; dense city tiles average
 * ~200 KB and the label font adds up to 10 MB, so size is the limit that matters.
 */
export const MAX_TILES = 150;
/** Map kept around the route, for detours. */
const MARGIN_M = 800;

const clampLat = (lat: number) => Math.max(-85, Math.min(85, lat));

export function boundsAround(points: Point[], marginM = MARGIN_M): Bounds {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of points) {
    w = Math.min(w, p.lon); e = Math.max(e, p.lon);
    s = Math.min(s, p.lat); n = Math.max(n, p.lat);
  }
  const dLat = marginM / 111_320;
  const dLon = dLat / Math.max(0.1, Math.cos((((s + n) / 2) * Math.PI) / 180));
  return [w - dLon, clampLat(s - dLat), e + dLon, clampLat(n + dLat)];
}

/** Tiles needed for the area, zoom 0 to MAX_ZOOM. */
export function tileCount([w, s, e, n]: Bounds): number {
  const x = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
  const y = (lat: number, z: number) =>
    Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
  let total = 0;
  for (let z = 0; z <= MAX_ZOOM; z++) total += (x(e, z) - x(w, z) + 1) * (y(s, z) - y(n, z) + 1);
  return total;
}

/** One area for most routes; long routes are cut in halves along the way until each part fits. */
export function offlineParts(points: Point[], maxTiles = MAX_TILES): Bounds[] {
  if (!points.length) return [];
  const b = boundsAround(points);
  if (points.length < 3 || tileCount(b) <= maxTiles) return [b];
  const mid = points.length >> 1;
  return [...offlineParts(points.slice(0, mid + 1), maxTiles), ...offlineParts(points.slice(mid), maxTiles)];
}
