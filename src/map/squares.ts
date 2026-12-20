/** GeoJSON for explored squares. Pure functions. */
import { parseTile, TILE_DEG } from '../explore/engine';

export type Rect = [number, number, number, number]; // west, south, east, north

export const rectPolygon = ([w, s, e, n]: Rect): GeoJSON.Feature<GeoJSON.Polygon> => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] },
});

/** Explored squares, merged into one rectangle per run of neighbours in a row. */
export function squaresGeoJSON(tiles: string[]): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const rows = new Map<number, number[]>();
  for (const key of tiles) {
    const t = parseTile(key);
    const row = rows.get(t.y) ?? [];
    row.push(t.x);
    rows.set(t.y, row);
  }
  const features: GeoJSON.Feature<GeoJSON.Polygon>[] = [];
  for (const [y, xs] of rows) {
    xs.sort((a, b) => a - b);
    let start = xs[0];
    for (let i = 1; i <= xs.length; i++) {
      if (i < xs.length && xs[i] === xs[i - 1] + 1) continue;
      features.push(rectPolygon([start * TILE_DEG, y * TILE_DEG, (xs[i - 1] + 1) * TILE_DEG, (y + 1) * TILE_DEG]));
      if (i < xs.length) start = xs[i];
    }
  }
  return { type: 'FeatureCollection', features };
}

export function squaresBounds(tiles: string[]): Rect | null {
  if (!tiles.length) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const key of tiles) {
    const t = parseTile(key);
    w = Math.min(w, t.x); e = Math.max(e, t.x + 1);
    s = Math.min(s, t.y); n = Math.max(n, t.y + 1);
  }
  return [w * TILE_DEG, s * TILE_DEG, e * TILE_DEG, n * TILE_DEG];
}

