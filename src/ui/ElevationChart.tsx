import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import type { Units } from '../domain/types';
import type { ProfilePoint } from '../metrics/elevation';
import { distanceUnit, distanceValue, elevation } from './format';
import { colors, radius, space, themed } from './theme';
import { t } from '../i18n';

const HEIGHT = 110;

/** Elevation profile: area chart of elevation over distance. */
export function ElevationChart({ profile, units, color = colors.primary }: { profile: ProfilePoint[]; units: Units; color?: string }) {
  const s = useS();
  const [width, setWidth] = useState(0);
  if (profile.length < 2) return null;

  const minE = Math.min(...profile.map((p) => p.eleM));
  const maxE = Math.max(...profile.map((p) => p.eleM));
  // Keep at least 20 m of vertical range so flat rides do not look like mountains.
  const span = Math.max(20, maxE - minE);
  const base = minE - (span - (maxE - minE)) / 2;
  const total = profile[profile.length - 1].distM || 1;
  const x = (d: number) => (d / total) * width;
  const y = (e: number) => HEIGHT - 4 - ((e - base) / span) * (HEIGHT - 8);

  const line = profile.map((p, i) => `${i ? 'L' : 'M'}${x(p.distM).toFixed(1)},${y(p.eleM).toFixed(1)}`).join(' ');
  const area = `${line} L${width},${HEIGHT} L0,${HEIGHT} Z`;

  return (
    <View
      style={s.root}
      accessible
      accessibilityLabel={t('Elevation profile, from {min} to {max}', { min: elevation(minE, units), max: elevation(maxE, units) })}
    >
      <View style={s.labels}>
        <Text style={s.label}>{elevation(maxE, units)}</Text>
        <Text style={s.label}>
          {distanceValue(total, units)} {distanceUnit(units)}
        </Text>
      </View>
      <View style={{ height: HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id="elev" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.45} />
                <Stop offset="1" stopColor={color} stopOpacity={0.03} />
              </LinearGradient>
            </Defs>
            <Path d={area} fill="url(#elev)" />
            <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
          </Svg>
        ) : null}
      </View>
      <Text style={s.label}>{elevation(minE, units)}</Text>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: {
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.m,
    gap: 4,
  },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: colors.text2, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
})
);
