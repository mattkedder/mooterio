import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { Fix, Units } from '../domain/types';
import { trackSvg } from '../map/track';
import { averageSpeedMps } from '../metrics/engine';
import { distanceUnit, distanceValue, duration, elevationUnit, elevationValue, rideDate, speedUnit, speedValue } from '../ui/format';
import { darkPalette, lightPalette } from '../ui/theme';
import { t } from '../i18n';

export type CardStyle = 'dark' | 'light' | 'clear';

export type CardRide = {
  title: string;
  startedAt: number;
  distanceM: number;
  movingMs: number;
  climbM: number | null;
};

const LOOK = {
  dark: { bg: darkPalette.bg, text: '#FFFFFF', text2: darkPalette.text2, track: darkPalette.primary, accent: darkPalette.primary, shadow: false },
  light: { bg: '#FFFFFF', text: lightPalette.text, text2: lightPalette.text2, track: lightPalette.track, accent: lightPalette.primary, shadow: false },
  // Transparent sticker for photos / Instagram stories: white text with a soft shadow.
  clear: { bg: 'transparent', text: '#FFFFFF', text2: '#FFFFFF', track: darkPalette.primary, accent: darkPalette.primary, shadow: true },
} as const;

export type CardRef = ComponentRef<typeof View>;

type Props = { ride: CardRide; segments: Fix[][]; units: Units; look: CardStyle; size: number; ref?: Ref<CardRef> };

/** Square, Strava-style share image: ride track plus key stats. Fixed colours, independent of the app theme. */
export function ShareCard({ ride, segments, units, look, size, ref }: Props) {
  const L = LOOK[look];
  const u = size / 100; // 1 unit = 1% of card width, so the layout scales to any size
  const pad = 6 * u;
  const trackH = size * 0.5;
  const trackW = size - 2 * pad;
  const track = trackSvg(segments, trackW, trackH, 3 * u);
  const shadow = L.shadow ? { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 1.2 * u, textShadowOffset: { width: 0, height: 0.3 * u } } : null;
  const avg = averageSpeedMps(ride);

  const stats = [
    { label: t('Distance'), value: distanceValue(ride.distanceM, units), unit: distanceUnit(units) },
    { label: t('Time'), value: duration(ride.movingMs), unit: '' },
    { label: t('Avg speed'), value: speedValue(avg, units), unit: speedUnit(units) },
    { label: t('Climb'), value: ride.climbM !== null ? elevationValue(ride.climbM, units) : '—', unit: ride.climbM !== null ? elevationUnit(units) : '' },
  ];

  return (
    <View ref={ref} collapsable={false} style={[s.card, { width: size, height: size, padding: pad, backgroundColor: L.bg }]}>
      <View>
        <Text style={[s.title, { color: L.text, fontSize: 5.2 * u }, shadow]} numberOfLines={1}>
          {ride.title}
        </Text>
        <Text style={[{ color: L.text2, fontSize: 3.2 * u, marginTop: 0.5 * u }, shadow]}>{rideDate(ride.startedAt)}</Text>
      </View>

      <View style={{ height: trackH, justifyContent: 'center' }}>
        {track ? (
          <Svg width={trackW} height={trackH}>
            {L.shadow
              ? track.paths.map((d, i) => (
                  <Path key={`s${i}`} d={d} stroke="rgba(0,0,0,0.35)" strokeWidth={2.2 * u} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                ))
              : null}
            {track.paths.map((d, i) => (
              <Path key={i} d={d} stroke={L.track} strokeWidth={1.3 * u} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ))}
            <Circle cx={track.start[0]} cy={track.start[1]} r={1.6 * u} fill={L.bg === 'transparent' ? '#FFFFFF' : L.bg} stroke={L.track} strokeWidth={0.8 * u} />
            <Circle cx={track.end[0]} cy={track.end[1]} r={1.6 * u} fill={L.track} />
          </Svg>
        ) : null}
      </View>

      <View style={s.grid}>
        {stats.map((st) => (
          <View key={st.label} style={{ width: '50%', marginBottom: 2.5 * u }}>
            <Text style={[{ color: L.text2, fontSize: 3 * u, fontWeight: '700', letterSpacing: 0.2 * u }, shadow]}>{st.label.toUpperCase()}</Text>
            <Text style={[s.value, { color: L.text, fontSize: 7.5 * u }, shadow]} numberOfLines={1}>
              {st.value}
              {st.unit ? <Text style={{ fontSize: 3.6 * u, fontStyle: 'normal', fontWeight: '700' }}> {st.unit}</Text> : null}
            </Text>
          </View>
        ))}
      </View>

      <Text style={[s.brand, { color: L.text, fontSize: 4 * u, right: pad, bottom: pad * 0.8 }, shadow]}>
        mooterio<Text style={{ color: L.accent }}>.</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { justifyContent: 'space-between', overflow: 'hidden' },
  title: { fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  value: { fontWeight: '900', fontStyle: 'italic' },
  brand: { position: 'absolute', fontWeight: '900', fontStyle: 'italic' },
});
