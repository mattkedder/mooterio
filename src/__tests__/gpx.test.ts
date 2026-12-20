import { describe, expect, it } from '@jest/globals';
import { buildGpx, gpxFileName } from '../gpx/build';

const fix = (ts: number, lat: number, altitude: number | null = 12.34) => ({
  ts, lat, lon: 106.8, accuracy: 5, speed: 5, altitude,
});

describe('GPX export', () => {
  const t0 = Date.UTC(2026, 11, 19, 1, 2, 3);

  it('writes a GPX 1.1 track with one segment per recording segment', () => {
    const gpx = buildGpx('Morning <ride> & co', t0, [[fix(t0, -6.2), fix(t0 + 1000, -6.19999)], [], [fix(t0 + 60000, -6.1, null)]]);
    expect(gpx).toContain('<gpx version="1.1" creator="Mooterio" xmlns="http://www.topografix.com/GPX/1/1">');
    expect(gpx.match(/<trkseg>/g)).toHaveLength(2); // empty segment skipped
    expect(gpx.match(/<trkpt /g)).toHaveLength(3);
    expect(gpx).toContain('<trkpt lat="-6.2000000" lon="106.8000000"><ele>12.3</ele><time>2026-12-19T01:02:03.000Z</time></trkpt>');
    expect(gpx).toContain('<trkpt lat="-6.1000000" lon="106.8000000"><time>2026-12-19T01:03:03.000Z</time></trkpt>');
    expect(gpx).toContain('<name>Morning &lt;ride&gt; &amp; co</name>');
    expect(gpx).toContain('<type>cycling</type>');
  });

  it('makes a safe file name', () => {
    expect(gpxFileName('Morning ride!', t0)).toMatch(/^mooterio-\d{8}-\d{4}-morning-ride\.gpx$/);
    expect(gpxFileName('???', t0)).toMatch(/-ride\.gpx$/);
  });
});
