import type { Fix } from '../domain/types';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const iso = (ts: number) => new Date(ts).toISOString();

/** GPX 1.1 track with one <trkseg> per recording segment (pauses and GPS gaps stay visible). */
export function buildGpx(title: string, startedAt: number, segments: Fix[][]): string {
  const segs = segments
    .filter((pts) => pts.length > 0)
    .map(
      (pts) =>
        '    <trkseg>\n' +
        pts
          .map(
            (p) =>
              `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">` +
              (p.altitude !== null ? `<ele>${p.altitude.toFixed(1)}</ele>` : '') +
              `<time>${iso(p.ts)}</time></trkpt>`
          )
          .join('\n') +
        '\n    </trkseg>'
    )
    .join('\n');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<gpx version="1.1" creator="Mooterio" xmlns="http://www.topografix.com/GPX/1/1">\n' +
    `  <metadata><name>${esc(title)}</name><time>${iso(startedAt)}</time></metadata>\n` +
    '  <trk>\n' +
    `    <name>${esc(title)}</name>\n` +
    '    <type>cycling</type>\n' +
    segs +
    '\n  </trk>\n</gpx>\n'
  );
}

export const gpxFileName = (title: string, startedAt: number) => rideFileName(title, startedAt, 'gpx');

export function rideFileName(title: string, startedAt: number, ext: 'gpx' | 'fit'): string {
  const d = new Date(startedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ride';
  return `mooterio-${stamp}-${slug}.${ext}`;
}
