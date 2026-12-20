import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BADGES, ZONES, XP } from '../../explore/engine';
import { CATEGORIES, listSpots, useProgress } from '../../explore/store';
import { Icon, ListGroup, ListItem, SectionLabel, Stat, Title } from '../../ui/components';
import { showDialog } from '../../ui/Dialog';
import { rideDate } from '../../ui/format';
import { colors, radius, space, themed } from '../../ui/theme';

/** Offline exploration progress: level, zones, badges and pinned spots. */
export default function Explore() {
  const s = useS();
  const p = useProgress();
  // Spots are re-read together with progress (useProgress refreshes on focus).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const spots = useMemo(() => listSpots(), [p]);
  const lv = p.level;
  const into = p.xp - lv.min;
  const span = lv.next !== null ? lv.next - lv.min : 1;
  const earned = new Map(p.badges.map((b) => [b.code, b.earnedAt]));

  const explainXp = () =>
    showDialog(
      'How XP works',
      `XP rewards exploring, not speed.\n\n• Ride of 1 km or more: +${XP.ride}\n• First ride in a zone: +${XP.newZone}\n• New map square (~500 m): +${XP.newTile} (max ${XP.maxTilesPerRide} per ride)\n• New spot: +${XP.spot} (not near an earlier one)`
    );

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Title>Explorer</Title>

        <Pressable style={s.levelCard} onPress={explainXp} accessibilityRole="button" accessibilityLabel={`Level ${lv.n}, ${lv.name}, ${p.xp} XP`}>
          <View style={s.levelTop}>
            <View style={s.levelBadge}>
              <Text style={s.levelBadgeText}>{lv.n}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.levelName}>{lv.name}</Text>
              <Text style={s.levelXp}>{p.xp} XP</Text>
            </View>
            <Icon name="info-outline" color={colors.text2} />
          </View>
          <View style={s.bar}>
            <View style={[s.barFill, { width: `${Math.min(100, (into / span) * 100)}%` }]} />
          </View>
          <Text style={s.levelNext}>{lv.next !== null ? `${lv.next - p.xp} XP to level ${lv.n + 1}` : 'Highest level reached'}</Text>
        </Pressable>

        <View style={s.stats}>
          <Stat label="ZONES" value={`${p.zones.length}/${ZONES.length}`} />
          <Stat label="SQUARES" value={String(p.tiles)} />
          <Stat label="SPOTS" value={String(p.spots)} />
        </View>

        <SectionLabel>Zones</SectionLabel>
        <View style={s.zones}>
          {ZONES.map((z) => {
            const on = p.zones.includes(z.code);
            return (
              <View key={z.code} style={[s.zone, on && s.zoneOn]} accessible accessibilityLabel={`${z.name}: ${on ? 'visited' : 'not visited'}`}>
                <Icon name={on ? 'check' : 'lock'} size={18} color={on ? colors.onPrimary : colors.text2} />
                <Text style={[s.zoneText, on && s.zoneTextOn]} numberOfLines={1}>
                  {z.name}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={s.note}>Zones are approximate areas around each town.</Text>

        <SectionLabel>Badges</SectionLabel>
        <View style={s.badges}>
          {BADGES.map((b) => {
            const at = earned.get(b.code);
            return (
              <View key={b.code} style={[s.badge, at !== undefined && s.badgeOn]} accessible accessibilityLabel={`${b.name}: ${at !== undefined ? 'earned' : b.how}`}>
                <Icon name={at !== undefined ? 'trophy' : 'lock'} size={26} color={at !== undefined ? colors.primary : colors.text2} />
                <Text style={[s.badgeName, at === undefined && s.dim]} numberOfLines={2}>
                  {b.name}
                </Text>
                <Text style={s.badgeHow} numberOfLines={2}>
                  {at !== undefined ? rideDate(at).split(',').slice(0, 2).join(',') : b.how}
                </Text>
              </View>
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
    levelCard: { backgroundColor: colors.surface, borderRadius: radius.l, borderWidth: 1, borderColor: colors.border, padding: space.l, gap: space.m },
    levelTop: { flexDirection: 'row', alignItems: 'center', gap: space.m },
    levelBadge: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    levelBadgeText: { color: colors.onPrimary, fontSize: 28, fontWeight: '900' },
    levelName: { color: colors.text, fontSize: 20, fontWeight: '800' },
    levelXp: { color: colors.text2, fontSize: 15, fontWeight: '700' },
    bar: { height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' },
    barFill: { height: 10, backgroundColor: colors.primary },
    levelNext: { color: colors.text2, fontSize: 14 },
    stats: { flexDirection: 'row', gap: space.m },
    zones: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
    zone: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      width: '48.5%',
      minHeight: 44,
      paddingHorizontal: space.m,
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    zoneOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    zoneText: { color: colors.text2, fontSize: 15, fontWeight: '700', flex: 1 },
    zoneTextOn: { color: colors.onPrimary },
    note: { color: colors.text2, fontSize: 13 },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
    badge: {
      width: '31.5%',
      minHeight: 120,
      padding: space.s,
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      gap: 4,
    },
    badgeOn: { borderColor: colors.primary },
    badgeName: { color: colors.text, fontSize: 14, fontWeight: '800', textAlign: 'center' },
    badgeHow: { color: colors.text2, fontSize: 12, textAlign: 'center' },
    dim: { color: colors.text2 },
    empty: { flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.m },
    emptyText: { color: colors.text2, fontSize: 15, flex: 1 },
  })
);
