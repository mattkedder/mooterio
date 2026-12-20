import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BADGES, JOURNEY, TIERS, XP } from '../../explore/engine';
import { CATEGORIES, listSpots, useProgress } from '../../explore/store';
import { ExploreMap } from '../../map/ExploreMap';
import { useUnits } from '../../settings/store';
import { Icon, ListGroup, ListItem, SectionLabel, Stat, Title } from '../../ui/components';
import { showDialog } from '../../ui/Dialog';
import { distanceUnit, distanceValue } from '../../ui/format';
import { colors, radius, space, themed } from '../../ui/theme';

const TIER_COLORS = ['#C8803E', '#A9B4BE', '#E6B422', '#7FD3E6'];
const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');

/** Offline exploration: level, explored map, journey, badges and spots. */
export default function Explore() {
  const s = useS();
  const p = useProgress();
  const [units] = useUnits();
  // Spots are re-read together with progress (useProgress refreshes on focus).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const spots = useMemo(() => listSpots(), [p]);
  const lv = p.level;
  const j = p.journey;
  const km = (v: number) => `${distanceValue(v * 1000, units)} ${distanceUnit(units)}`;

  const explainXp = () =>
    showDialog(
      'How XP works',
      `XP rewards exploring, not speed.\n\n• Ride of 1 km or more: +${XP.ride}\n• New square (~500 m): +${XP.newTile}, max ${XP.maxTilesPerRide} per ride\n• New area (~5 km): +${XP.newArea}\n• New region (~50 km): +${XP.newRegion}\n• Max square grows: +${XP.squareStep}\n• Journey stop reached: +${XP.stop}\n• New spot: +${XP.spot}\n• Badge tier: +${XP.tier.join(' / ')}`
    );
  const explainJourney = () =>
    showDialog(
      'Lifetime journey',
      `Every ride moves you along, using your total distance. Rough road distances from Jakarta.\n\n${JOURNEY.slice(1)
        .map((st, i) => `${i + 1 <= j.reached ? '✓' : '○'}  ${st.name} · ${km(st.km)}`)
        .join('\n')}`
    );
  const explainBadge = (code: string) => {
    const b = BADGES.find((x) => x.code === code)!;
    const mine = p.badges.find((x) => x.code === code)!;
    showDialog(
      b.name,
      `${fmt(mine.value)} ${b.unit} so far.\n\n${b.steps
        .map((step, i) => `${i < mine.tier ? '✓' : '○'}  ${TIERS[i]}: ${fmt(step)} ${b.unit}`)
        .join('\n')}`
    );
  };

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Title>Explorer</Title>

        <Pressable style={s.card} onPress={explainXp} accessibilityRole="button" accessibilityLabel={`Level ${lv.n}, ${lv.name}, ${p.xp} XP`}>
          <View style={s.row}>
            <View style={s.levelBadge}>
              <Text style={s.levelBadgeText}>{lv.n}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{lv.name}</Text>
              <Text style={s.sub}>{fmt(p.xp)} XP</Text>
            </View>
            <Icon name="info-outline" color={colors.text2} />
          </View>
          <View style={s.bar}>
            <View style={[s.barFill, { width: `${Math.min(100, ((p.xp - lv.min) / (lv.next - lv.min)) * 100)}%` }]} />
          </View>
          <Text style={s.sub}>{fmt(lv.next - p.xp)} XP to level {lv.n + 1}</Text>
        </Pressable>

        <Pressable onPress={() => router.push('/squares')} accessibilityRole="button" accessibilityLabel="Open the explored map">
          <ExploreMap tiles={p.tiles} square={p.square} mode="preview" style={s.map} />
          <View style={s.mapOpen} pointerEvents="none">
            <Icon name="maximize" size={20} color={colors.text} />
          </View>
        </Pressable>

        <View style={s.stats}>
          <Stat label="SQUARES" value={fmt(p.tiles.length)} />
          <Stat label="MAX SQUARE" value={p.square.size ? `${p.square.size}×${p.square.size}` : '—'} />
        </View>
        <View style={s.stats}>
          <Stat label="AREAS" value={fmt(p.areas)} />
          <Stat label="REGIONS" value={fmt(p.regions)} />
        </View>

        <Pressable style={s.card} onPress={explainJourney} accessibilityRole="button" accessibilityLabel={`Journey: ${km(p.km)} ridden${j.to ? `, next stop ${j.to.name}` : ''}`}>
          <View style={s.row}>
            <Icon name="route" size={28} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{j.to ? `${j.from.name} → ${j.to.name}` : j.from.name}</Text>
              <Text style={s.sub}>{km(p.km)} ridden</Text>
            </View>
            <Icon name="info-outline" color={colors.text2} />
          </View>
          <View style={s.bar}>
            <View style={[s.barFill, { width: `${Math.min(100, j.fraction * 100)}%` }]} />
          </View>
          <Text style={s.sub}>{j.to ? `${km(j.to.km - p.km)} to ${j.to.name}` : 'Journey complete'}</Text>
        </Pressable>

        <SectionLabel>Badges</SectionLabel>
        <View style={s.badges}>
          {BADGES.map((b) => {
            const mine = p.badges.find((x) => x.code === b.code)!;
            const tier = mine.tier;
            const color = tier ? TIER_COLORS[tier - 1] : colors.text2;
            const next = b.steps[tier];
            return (
              <Pressable
                key={b.code}
                style={[s.badge, tier > 0 && { borderColor: color }]}
                onPress={() => explainBadge(b.code)}
                accessibilityRole="button"
                accessibilityLabel={`${b.name}: ${tier ? TIERS[tier - 1] : 'locked'}`}
              >
                <Icon name={tier ? 'trophy' : 'lock'} size={26} color={color} />
                <Text style={[s.badgeName, !tier && s.dim]} numberOfLines={2}>
                  {b.name}
                </Text>
                <Text style={[s.badgeTier, { color }]}>{tier ? TIERS[tier - 1] : 'Locked'}</Text>
                <View style={s.dots}>
                  {TIERS.map((_, i) => (
                    <View key={i} style={[s.dot, i < tier && { backgroundColor: TIER_COLORS[i] }]} />
                  ))}
                </View>
                {next !== undefined ? (
                  <Text style={s.badgeHow} numberOfLines={1}>
                    {fmt(mine.value)}/{fmt(next)}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <SectionLabel>Spots</SectionLabel>
        {spots.length ? (
          <ListGroup>
            {spots.map((sp) => (
              <ListItem
                key={sp.id}
                icon="map-pin"
                label={sp.name}
                value={CATEGORIES.find((c) => c.id === sp.category)?.label}
                onPress={() => router.push(`/spot/${sp.id}`)}
              />
            ))}
          </ListGroup>
        ) : (
          <View style={s.empty}>
            <Icon name="map-pin" color={colors.text2} />
            <Text style={s.emptyText}>During a ride, tap the pin button to save a spot.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    scroll: { padding: space.l, gap: space.m, paddingBottom: space.xl },
    card: { backgroundColor: colors.surface, borderRadius: radius.l, borderWidth: 1, borderColor: colors.border, padding: space.l, gap: space.m },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
    levelBadge: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    levelBadgeText: { color: colors.onPrimary, fontSize: 26, fontWeight: '900' },
    cardTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
    sub: { color: colors.text2, fontSize: 14, fontWeight: '600' },
    bar: { height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' },
    barFill: { height: 10, backgroundColor: colors.primary },
    map: { height: 220 },
    mapOpen: {
      position: 'absolute',
      top: space.s,
      right: space.s,
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface + 'E6',
      alignItems: 'center',
      justifyContent: 'center',
    },
    stats: { flexDirection: 'row', gap: space.m },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
    badge: {
      width: '31.5%',
      minHeight: 130,
      padding: space.s,
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      gap: 3,
    },
    badgeName: { color: colors.text, fontSize: 14, fontWeight: '800', textAlign: 'center' },
    badgeTier: { fontSize: 12, fontWeight: '800' },
    dots: { flexDirection: 'row', gap: 4 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
    badgeHow: { color: colors.text2, fontSize: 12 },
    dim: { color: colors.text2 },
    empty: { flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.m },
    emptyText: { color: colors.text2, fontSize: 15, flex: 1 },
  })
);
