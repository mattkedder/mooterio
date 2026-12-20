import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, space, themed } from './theme';

export type ChartBar = { label: string; value: number; current: boolean; a11y: string };

const HEIGHT = 120;

/** Simple vertical bar chart. Tap a bar to show its value. */
export function BarChart({
  bars,
  selected,
  onSelect,
  format,
}: {
  bars: ChartBar[];
  selected: number;
  onSelect: (i: number) => void;
  format: (v: number) => string;
}) {
  const s = useS();
  const max = Math.max(...bars.map((b) => b.value), 0);
  return (
    <View style={s.root}>
      <View style={s.bars}>
        {bars.map((b, i) => {
          const h = max > 0 ? Math.max(4, (b.value / max) * HEIGHT) : 4;
          const isSel = i === selected;
          return (
            <Pressable
              key={i}
              style={s.col}
              onPress={() => onSelect(i)}
              accessibilityRole="button"
              accessibilityLabel={`${b.a11y}: ${format(b.value)}`}
              accessibilityState={{ selected: isSel }}
            >
              <Text style={[s.value, !isSel && { opacity: 0 }]} numberOfLines={1}>
                {format(b.value)}
              </Text>
              <View
                style={[
                  s.bar,
                  { height: h },
                  b.value === 0 ? s.empty : isSel || b.current ? s.on : s.off,
                  isSel && b.value > 0 && s.on,
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={s.labels}>
        {bars.map((b, i) => (
          <Text key={i} style={[s.label, (i === selected || b.current) && { color: colors.text }]} numberOfLines={1}>
            {b.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { gap: space.xs },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s, height: HEIGHT + 22 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  value: { color: colors.text, fontSize: 11, fontWeight: '700', marginBottom: 4 },
  bar: { width: '100%', borderRadius: 6 },
  on: { backgroundColor: colors.primary },
  off: { backgroundColor: colors.primary, opacity: 0.35 },
  empty: { backgroundColor: colors.border },
  labels: { flexDirection: 'row', gap: space.s },
  label: { flex: 1, textAlign: 'center', color: colors.text2, fontSize: 11, fontWeight: '600' },
})
);
