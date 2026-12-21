import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BADGES, JOURNEY, TIERS, XP } from '../../explore/engine';
import { CATEGORIES, listSpots, useProgress } from '../../explore/store';
import { ExploreMap } from '../../map/ExploreMap';
import { useUnits } from '../../settings/store';
import { Icon, ListGroup, ListItem } from '../../ui/components';
import { showDialog } from '../../ui/Dialog';
import { distanceUnit, distanceValue } from '../../ui/format';
import { colors, radius, space, themed } from '../../ui/theme';

const TIER_COLORS = ['#C8803E', '#A9B4BE', '#E6B422', '#7FD3E6'];
const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');
/** How far the sheet overlaps the bottom of the map. */
const OVERLAP = 24;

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
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const mapH = Math.round(winH * 0.4);
  const [scrollY] = useState(() => new Animated.Value(0));
  // Status bar strip: see-through over the map, solid once the sheet slides under it.
  const scrimOpacity = scrollY.interpolate({
    inputRange: [0, Math.max(1, mapH - OVERLAP - insets.top)],
    outputRange: [0.6, 1],
    extrapolate: 'clamp',
  });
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

  const stats: [string, string][] = [
    ['Squares', fmt(p.tiles.length)],
    ['Max square', p.square.size ? `${p.square.size}×${p.square.size}` : '—'],
    ['Areas', fmt(p.areas)],
    ['Regions', fmt(p.regions)],
  ];

  return (
    <View style={s.root}>
      {/* Explored squares, edge to edge under the status bar. */}
      <ExploreMap
        tiles={p.tiles}
        square={p.square}
        mode="preview"
        edge
        style={[s.map, { height: mapH }]}
        padding={{ top: insets.top + 64, right: 24, bottom: OVERLAP + 24, left: 24 }}
        creditBottom={OVERLAP + 6}
      />

      <Animated.ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{ paddingTop: mapH - OVERLAP }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        {/* Over the map: tap to open it. Title and button scroll away with it. */}
        <Pressable
          style={[s.mapTap, { height: mapH - OVERLAP }]}
          onPress={() => router.push('/squares')}
          accessibilityRole="button"
          accessibilityLabel="Open the explored map"
        >
          <View style={[s.header, { top: insets.top + space.s }]} pointerEvents="none">
            <Text style={s.title}>Explorer</Text>
            <View style={s.mapOpen}>
              <Icon name="maximize" size={20} color={colors.text} />
            </View>
          </View>
        </Pressable>
        <View style={[s.sheet, { minHeight: winH - mapH + OVERLAP }]}>
          <View style={s.grabber} />

          <Pressable
            style={({ pressed }) => [s.level, pressed && s.pressed]}
            onPress={explainXp}
            accessibilityRole="button"
            accessibilityLabel={`Level ${lv.n}, ${lv.name}, ${p.xp} XP`}
          >
            <View style={s.row}>
              <View style={s.levelBadge}>
                <Text style={s.levelBadgeText}>{lv.n}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle}>{lv.name}</Text>
                <Text style={s.sub}>
                  {fmt(p.xp)} XP · {fmt(lv.next - p.xp)} to level {lv.n + 1}
                </Text>
              </View>
              <Icon name="info-outline" size={20} color={colors.text2} />
            </View>
            <View style={s.bar}>
              <View style={[s.barFill, { width: `${Math.min(100, ((p.xp - lv.min) / (lv.next - lv.min)) * 100)}%` }]} />
            </View>
          </Pressable>

          <View style={s.stats}>
            {stats.map(([label, value]) => (
              <View key={label} style={s.stat} accessible accessibilityLabel={`${label}: ${value}`}>
                <Text style={s.statValue}>{value}</Text>
                <Text style={s.statLabel}>{label}</Text>
              </View>
            ))}
          </View>

          <Pressable
            style={({ pressed }) => [s.tile, pressed && s.pressed]}
            onPress={explainJourney}
            accessibilityRole="button"
            accessibilityLabel={`Journey: ${km(p.km)} ridden${j.to ? `, next stop ${j.to.name}` : ''}`}
          >
            <View style={s.row}>
              <View style={s.iconWrap}>
                <Icon name="route" size={22} color={colors.onSoft} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle}>{j.to ? `${j.from.name} → ${j.to.name}` : j.from.name}</Text>
                <Text style={s.sub}>{j.to ? `${km(j.to.km - p.km)} to go` : 'Journey complete'}</Text>
              </View>
            </View>
            <View style={s.bar}>
              <View style={[s.barFill, { width: `${Math.min(100, j.fraction * 100)}%` }]} />
            </View>
          </Pressable>

          <Text style={s.section}>Badges</Text>
          <View style={s.badges}>
            {BADGES.map((b) => {
              const mine = p.badges.find((x) => x.code === b.code)!;
              const tier = mine.tier;
              const color = tier ? TIER_COLORS[tier - 1] : colors.text2;
              const next = b.steps[tier];
              return (
                <Pressable
                  key={b.code}
                  style={({ pressed }) => [s.badge, pressed && s.pressed]}
                  onPress={() => explainBadge(b.code)}
                  accessibilityRole="button"
                  accessibilityLabel={`${b.name}: ${tier ? TIERS[tier - 1] : 'locked'}`}
                >
                  <View style={[s.badgeIcon, { backgroundColor: tier ? color + '33' : colors.bg }]}>
                    <Icon name={tier ? 'trophy' : 'lock'} size={22} color={color} />
                  </View>
                  <Text style={[s.badgeName, !tier && s.dim]} numberOfLines={1}>
                    {b.name}
                  </Text>
                  <View style={s.dots}>
                    {TIERS.map((_, i) => (
                      <View key={i} style={[s.dot, i < tier && { backgroundColor: TIER_COLORS[i] }]} />
                    ))}
                  </View>
                  <Text style={s.badgeHow} numberOfLines={1}>
                    {next !== undefined ? `${fmt(mine.value)}/${fmt(next)}` : TIERS[3]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={s.section}>Spots</Text>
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
              <Text style={s.emptyText}>Tap the pin while riding to save a spot.</Text>
            </View>
          )}
        </View>
      </Animated.ScrollView>

      <Animated.View style={[s.scrim, { height: insets.top, opacity: scrimOpacity }]} pointerEvents="none" />
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    map: { position: 'absolute', top: 0, left: 0, right: 0 },
    mapTap: { position: 'absolute', top: 0, left: 0, right: 0 },
    sheet: {
      backgroundColor: colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: space.l,
      paddingBottom: space.xl,
      gap: space.l,
    },
    grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: space.s },
    pressed: { opacity: 0.7 },
    level: { gap: space.m },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
    levelBadge: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
    levelBadgeText: { color: colors.onFill, fontSize: 22, fontWeight: '900' },
    cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
    sub: { color: colors.text2, fontSize: 14 },
    bar: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
    barFill: { height: 6, borderRadius: 3, backgroundColor: colors.fill },
    stats: { flexDirection: 'row' },
    stat: { flex: 1 },
    statValue: { color: colors.text, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
    statLabel: { color: colors.text2, fontSize: 13, marginTop: 2 },
    tile: { backgroundColor: colors.surface, borderRadius: radius.l, padding: space.l, gap: space.m },
    iconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
    section: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: space.s, marginBottom: -space.s },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
    badge: {
      width: '31.5%',
      paddingVertical: space.m,
      paddingHorizontal: space.s,
      borderRadius: radius.l,
      backgroundColor: colors.surface,
      alignItems: 'center',
      gap: 4,
    },
    badgeIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    badgeName: { color: colors.text, fontSize: 14, fontWeight: '800', textAlign: 'center' },
    dots: { flexDirection: 'row', gap: 4 },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
    badgeHow: { color: colors.text2, fontSize: 12 },
    dim: { color: colors.text2 },
    empty: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.s },
    emptyText: { color: colors.text2, fontSize: 15, flex: 1 },
    scrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
    header: {
      position: 'absolute',
      left: space.l,
      right: space.l,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: { color: colors.text, fontSize: 28, fontWeight: '800' },
    mapOpen: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface + 'E6',
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
