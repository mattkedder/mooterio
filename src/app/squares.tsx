import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useProgress } from '../explore/store';
import { ExploreMap } from '../map/ExploreMap';
import { IconButton } from '../ui/components';
import { colors, radius, space, themed } from '../ui/theme';

/** Full-screen map of every explored square. */
export default function Squares() {
  const s = useS();
  const p = useProgress();
  const insets = useSafeAreaInsets();
  return (
    <View style={s.root}>
      <ExploreMap tiles={p.tiles} square={p.square} mode="full" style={s.map} />
      <View style={[s.top, { top: insets.top + space.s }]}>
        <View style={s.btn}>
          <IconButton icon="arrow-back" label="Back" onPress={() => router.back()} />
        </View>
        <View style={s.pill}>
          <Text style={s.pillText}>
            {p.tiles.length.toLocaleString('en-US')} squares{p.square.size ? ` · max ${p.square.size}×${p.square.size}` : ''}
          </Text>
        </View>
      </View>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    map: { flex: 1, borderRadius: 0, borderWidth: 0 },
    top: { position: 'absolute', left: space.m, right: space.m, flexDirection: 'row', alignItems: 'center', gap: space.s },
    btn: { backgroundColor: colors.surface + 'E6', borderRadius: radius.l },
    pill: { backgroundColor: colors.surface + 'E6', borderRadius: radius.l, paddingHorizontal: space.m, paddingVertical: space.s },
    pillText: { color: colors.text, fontSize: 15, fontWeight: '800' },
  })
);
