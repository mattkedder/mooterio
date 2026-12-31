import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LEVEL_NAMES, XP } from '../explore/engine';
import { useProgress } from '../explore/store';
import { IconButton } from '../ui/components';
import { showDialog } from '../ui/Dialog';
import { Muter } from '../ui/Muter';
import { colors, radius, space, themed } from '../ui/theme';
import { t, tr } from '../i18n';

const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');

const explainXp = () =>
  showDialog(
    t('How XP works'),
    [
      `${t('XP rewards exploring, not speed.')}\n`,
      t('Ride of 1 km or more: +{n}', { n: XP.ride }),
      t('New square (~500 m): +{n}, max {max} per ride', { n: XP.newTile, max: XP.maxTilesPerRide }),
      t('New area (~5 km): +{n}', { n: XP.newArea }),
      t('New region (~50 km): +{n}', { n: XP.newRegion }),
      t('Max square grows: +{n}', { n: XP.squareStep }),
      t('Journey stop reached: +{n}', { n: XP.stop }),
      t('New spot: +{n}', { n: XP.spot }),
      t('Badge tier: +{n}', { n: XP.tier.join(' / ') }),
    ].join('\n• ')
  );

/** Si Muter's collection: every level name with his gear, the ones still to earn in grey. */
export default function Levels() {
  const s = useS();
  const { level, xp } = useProgress();
  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon="arrow-back" label={t('Back')} onPress={() => router.back()} />
        <IconButton icon="info-outline" label={t('How XP works')} onPress={explainXp} />
      </View>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.hero}>
          <Muter level={level.n} size={168} />
          <Text style={s.number}>{t('Level {n}', { n: level.n })}</Text>
          <Text style={s.title}>{tr(level.name)}</Text>
          <Text style={s.sub}>
            {t('{xp} XP · {left} to level {n}', { xp: fmt(xp), left: fmt(level.next - xp), n: level.n + 1 })}
          </Text>
        </View>
        <View style={s.grid}>
          {LEVEL_NAMES.map(([from, name]) => {
            const locked = level.n < from;
            return (
              <View
                key={from}
                style={[s.item, name === level.name && s.current]}
                accessible
                accessibilityLabel={t(locked ? 'Level {n}, {name}, locked' : 'Level {n}', { n: from, name: tr(name) }) + (locked ? '' : `, ${tr(name)}`)}
              >
                <Muter level={from} size={88} locked={locked} />
                <Text style={[s.name, locked && s.dim]} numberOfLines={2}>
                  {tr(name)}
                </Text>
                <Text style={s.from}>{t('From level {n}', { n: from })}</Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.s },
    scroll: { padding: space.l, paddingTop: 0, gap: space.xl },
    hero: { alignItems: 'center', gap: 2 },
    number: { color: colors.primary, fontSize: 16, fontWeight: '800', marginTop: space.m },
    title: { color: colors.text, fontSize: 28, fontWeight: '800', textAlign: 'center' },
    sub: { color: colors.text2, fontSize: 15 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
    item: {
      width: '48.5%',
      alignItems: 'center',
      gap: 4,
      padding: space.m,
      borderRadius: radius.l,
      borderWidth: 2,
      borderColor: colors.surface,
      backgroundColor: colors.surface,
    },
    current: { borderColor: colors.fill },
    name: { color: colors.text, fontSize: 15, fontWeight: '800', textAlign: 'center', marginTop: 4 },
    from: { color: colors.text2, fontSize: 13 },
    dim: { color: colors.text2 },
  })
);
