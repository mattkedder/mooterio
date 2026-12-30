import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { Units } from '../domain/types';
import { gradeBand, type Climb } from '../metrics/climbs';
import type { Elevation } from '../metrics/elevation';
import { elevation } from './format';
import { colors, radius, space, themed, useTheme } from './theme';
import { t } from '../i18n';

const H = 170;
const PAD = { l: 38, r: 10, t: 10, b: 22 };
const M_PER_MI = 1609.344;

/** Gradient colours: <4%, 4–7%, 7–10%, >10%. Light theme uses darker shades for contrast. */
export function gradeColors(theme: 'dark' | 'light'): [string, string, string, string] {
  return theme === 'dark'
    ? ['#94D206', '#F2C94C', '#F2994A', '#FF6B6B']
    : ['#3F7300', '#A87F00', '#C75000', '#C62828'];
}

/** 1, 2 or 5 × 10ⁿ, so there are about `count` steps across `range`. */
function niceStep(range: number, count: number) {
  const raw = range / Math.max(1, count);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

const pct = (g: number) => `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%`;

type Props = {
  elev: Elevation;
  units: Units;
  /** Distance under the finger, or null when let go. */
  onScrub?: (distM: number | null) => void;
  /** Climb highlighted (index into elev.climbs). */
  selected: number | null;
  onSelect: (index: number | null) => void;
};

/**
 * Detailed elevation profile: chart coloured by gradient that you can scrub with a finger,
 * gradient breakdown, and the list of climbs.
 */
export function ElevationProfile({ elev, units, onScrub, selected, onSelect }: Props) {
  const s = useS();
  const { name: theme } = useTheme();
  const gc = gradeColors(theme);
  const [width, setWidth] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const { chart, climbs, breakdown, summary } = elev;

  const metric = units === 'metric';
  const dUnit = metric ? 1000 : M_PER_MI;
  const eUnit = metric ? 1 : 0.3048;
  const total = chart[chart.length - 1].distM || 1;

  // Vertical range in display units, on round numbers; at least 20 m so flat rides stay flat.
  const scale = useMemo(() => {
    const lo = summary.minM / eUnit, hi = summary.maxM / eUnit;
    const span = Math.max(metric ? 20 : 60, hi - lo);
    const step = niceStep(span, 3);
    const yMin = Math.floor((lo - (span - (hi - lo)) / 2) / step) * step;
    const yMax = Math.ceil((yMin + span + (lo - yMin > 0 ? lo - yMin : 0)) / step) * step;
    return { yMin, yMax: Math.max(yMax, yMin + step), step };
  }, [summary.minM, summary.maxM, eUnit, metric]);

  const plotW = Math.max(1, width - PAD.l - PAD.r);
  const plotH = H - PAD.t - PAD.b;
  const x = (d: number) => PAD.l + (d / total) * plotW;
  const y = (m: number) => PAD.t + (1 - (m / eUnit - scale.yMin) / (scale.yMax - scale.yMin)) * plotH;

  // One line and one area per run of the same gradient band (few SVG nodes even on long rides).
  const runs = useMemo(() => {
    if (!width) return [];
    const out: { band: number; line: string; area: string }[] = [];
    let i = 0;
    while (i < chart.length - 1) {
      const band = gradeBand(chart[i + 1].grade);
      let j = i + 1;
      while (j < chart.length - 1 && gradeBand(chart[j + 1].grade) === band) j++;
      const pts = chart.slice(i, j + 1);
      const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.distM).toFixed(1)},${y(p.eleM).toFixed(1)}`).join(' ');
      const base = (H - PAD.b).toFixed(1);
      out.push({ band, line, area: `${line} L${x(pts[pts.length - 1].distM).toFixed(1)},${base} L${x(pts[0].distM).toFixed(1)},${base} Z` });
      i = j;
    }
    return out;
    // x and y only change with width and scale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart, width, scale]);

  const xTicks = useMemo(() => {
    const step = niceStep(total / dUnit, width < 320 ? 4 : 6);
    const out: number[] = [];
    for (let v = 0; v <= total / dUnit + 1e-9; v += step) out.push(v);
    return { values: out, step };
  }, [total, dUnit, width]);

  const yTicks: number[] = [];
  for (let v = scale.yMin; v <= scale.yMax + 1e-9; v += scale.step) yTicks.push(v);

  // Finger position → nearest chart point.
  const indexAtX = (px: number) => {
    const d = ((px - PAD.l) / plotW) * total;
    let best = 0;
    for (let k = 1; k < chart.length; k++) if (Math.abs(chart[k].distM - d) < Math.abs(chart[best].distM - d)) best = k;
    return best;
  };
  // Touch: show the point under the finger. A vertical swipe hands over to the sheet's scrolling.
  const scrubTo = (px: number) => {
    const k = indexAtX(px);
    if (k === cursor) return;
    setCursor(k);
    onScrub?.(chart[k].distM);
  };
  const release = () => {
    setCursor(null);
    onScrub?.(null);
  };
  const touch = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => true,
    onResponderGrant: (e: GestureResponderEvent) => scrubTo(e.nativeEvent.locationX),
    onResponderMove: (e: GestureResponderEvent) => scrubTo(e.nativeEvent.locationX),
    onResponderRelease: release,
    onResponderTerminate: release,
  };

  const cur = cursor !== null ? chart[cursor] : null;
  const sel: Climb | null = selected !== null ? climbs[selected] ?? null : null;
  const dist = (m: number) => `${(m / dUnit).toFixed(1)} ${metric ? 'km' : 'mi'}`;
  const bandTotal = breakdown.bands.reduce((a, b) => a + b, 0);

  return (
    <View style={s.root}>
      <View style={s.card}>
        <View style={s.readout} accessibilityLiveRegion="polite">
          {cur ? (
            <>
              <Text style={s.big}>{dist(cur.distM)}</Text>
              <Text style={s.big}>{elevation(cur.eleM, units)}</Text>
              <Text style={[s.big, { color: gc[gradeBand(cur.grade)] }]}>{pct(cur.grade)}</Text>
            </>
          ) : (
            <>
              <Text style={s.big}>{elevation(summary.maxM, units)}</Text>
              <Text style={s.small}>{t('highest')}</Text>
              <Text style={s.big}>{elevation(summary.minM, units)}</Text>
              <Text style={s.small}>{t('lowest')}</Text>
            </>
          )}
        </View>

        <View
          style={{ height: H }}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityLabel={t('Elevation profile from {min} to {max}. Drag across to see distance, height and gradient.', {
            min: elevation(summary.minM, units),
            max: elevation(summary.maxM, units),
          })}
          {...touch}
        >
          {width > 0 ? (
            <Svg width={width} height={H} pointerEvents="none">
              {yTicks.map((v) => {
                const yy = PAD.t + (1 - (v - scale.yMin) / (scale.yMax - scale.yMin)) * plotH;
                return (
                  <Line key={`g${v}`} x1={PAD.l} x2={width - PAD.r} y1={yy} y2={yy} stroke={colors.border} strokeWidth={1} />
                );
              })}
              {yTicks.map((v) => (
                <SvgText
                  key={`y${v}`}
                  x={PAD.l - 6}
                  y={PAD.t + (1 - (v - scale.yMin) / (scale.yMax - scale.yMin)) * plotH + 4}
                  fontSize={11}
                  fill={colors.text2}
                  textAnchor="end"
                >
                  {Math.round(v)}
                </SvgText>
              ))}
              {xTicks.values.map((v, k) => (
                <SvgText
                  key={`x${v}`}
                  x={Math.min(width - PAD.r - 2, x(v * dUnit))}
                  y={H - 6}
                  fontSize={11}
                  fill={colors.text2}
                  textAnchor={k === 0 ? 'start' : 'middle'}
                >
                  {xTicks.step < 1 ? v.toFixed(1) : String(Math.round(v))}
                </SvgText>
              ))}
              {sel ? (
                <Rect
                  x={x(sel.startM)}
                  y={PAD.t}
                  width={Math.max(2, x(sel.endM) - x(sel.startM))}
                  height={plotH}
                  fill={colors.text}
                  opacity={0.08}
                />
              ) : null}
              {runs.map((r, k) => (
                <Path key={`a${k}`} d={r.area} fill={gc[r.band]} opacity={0.18} />
              ))}
              {runs.map((r, k) => (
                <Path key={`l${k}`} d={r.line} stroke={gc[r.band]} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {cur ? (
                <>
                  <Line x1={x(cur.distM)} x2={x(cur.distM)} y1={PAD.t} y2={H - PAD.b} stroke={colors.text} strokeWidth={1} opacity={0.6} />
                  <Circle cx={x(cur.distM)} cy={y(cur.eleM)} r={5} fill={colors.bg} stroke={colors.text} strokeWidth={2} />
                </>
              ) : null}
            </Svg>
          ) : null}
        </View>

        <View style={s.statsRow}>
          <MiniStat label={t('Steepest')} value={pct(breakdown.maxGrade)} />
          <MiniStat label={t('Uphill')} value={dist(breakdown.upM)} />
          <MiniStat label={t('Flat')} value={dist(breakdown.flatM)} />
          <MiniStat label={t('Downhill')} value={dist(breakdown.downM)} />
        </View>

        {bandTotal > 0 ? (
          <>
            <View style={s.bar} accessible accessibilityLabel={t('Uphill distance by gradient')}>
              {breakdown.bands.map((b, k) => (b > 0 ? <View key={k} style={{ flex: b, backgroundColor: gc[k] }} /> : null))}
            </View>
            <View style={s.legend}>
              {['<4%', '4–7%', '7–10%', '>10%'].map((t, k) => (
                <View key={t} style={s.legendItem}>
                  <View style={[s.swatch, { backgroundColor: gc[k] }]} />
                  <Text style={s.small}>{t}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </View>

      <Text style={s.section}>{t('Climbs')}</Text>
      {climbs.length ? (
        <View style={s.card0}>
          {climbs.map((c, k) => (
            <Pressable
              key={k}
              onPress={() => onSelect(selected === k ? null : k)}
              style={({ pressed }) => [s.climb, k > 0 && s.climbLine, (selected === k || pressed) && s.climbOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: selected === k }}
              accessibilityLabel={t('Climb {n} at {at}: {length}, plus {gain}, average {avg} percent, steepest {max} percent', {
                n: k + 1,
                at: dist(c.startM),
                length: dist(c.lengthM),
                gain: elevation(c.gainM, units),
                avg: c.avgGrade.toFixed(1),
                max: c.maxGrade.toFixed(1),
              })}
            >
              <View style={[s.cat, { backgroundColor: gc[gradeBand(c.avgGrade)] }]}>
                <Text style={s.catText}>{c.category ? (c.category === 'HC' ? 'HC' : `C${c.category}`) : '—'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.climbTitle}>
                  {t('Climb {n}', { n: k + 1 })} <Text style={s.small}>{t('· at {at}', { at: dist(c.startM) })}</Text>
                </Text>
                <Text style={s.small}>
                  {t('{length} · +{gain} · avg {avg}% · max {max}%', {
                    length: dist(c.lengthM),
                    gain: elevation(c.gainM, units),
                    avg: c.avgGrade.toFixed(1),
                    max: c.maxGrade.toFixed(1),
                  })}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={s.empty}>{t('No real climbs on this one: nothing gains 20 m at 3% or more.')}</Text>
      )}
    </View>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  const s = useS();
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.small}>{label}</Text>
      <Text style={s.mid}>{value}</Text>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { gap: space.s },
    card: { backgroundColor: colors.surface, borderRadius: radius.l, padding: space.m, gap: space.s },
    card0: { backgroundColor: colors.surface, borderRadius: radius.l, overflow: 'hidden' },
    readout: { flexDirection: 'row', alignItems: 'baseline', gap: space.s, minHeight: 24 },
    big: { color: colors.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
    mid: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
    small: { color: colors.text2, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
    statsRow: { flexDirection: 'row', gap: space.s, marginTop: 4 },
    bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
    legend: { flexDirection: 'row', gap: space.m, flexWrap: 'wrap' },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    swatch: { width: 8, height: 8, borderRadius: 2 },
    section: { color: colors.text2, fontSize: 13, fontWeight: '700', marginTop: space.s, marginLeft: 2 },
    climb: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.m },
    climbLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    climbOn: { backgroundColor: colors.soft },
    cat: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    catText: { color: colors.bg, fontSize: 12, fontWeight: '800' },
    climbTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
    empty: { color: colors.text2, fontSize: 13, marginLeft: 2 },
  }),
);
