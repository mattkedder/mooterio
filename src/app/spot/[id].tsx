import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES, deleteSpot, getSpot, updateSpot, type SpotCategory } from '../../explore/store';
import { RideMap } from '../../map/RideMap';
import { IconButton, ListGroup, ListItem } from '../../ui/components';
import { showDialog } from '../../ui/Dialog';
import { rideDate } from '../../ui/format';
import { colors, space, themed } from '../../ui/theme';
import { t } from '../../i18n';

/** A pinned spot: name, category, where it is. */
export default function SpotDetail() {
  const s = useS();
  const { id } = useLocalSearchParams<{ id: string }>();
  const spot = useMemo(() => getSpot(Number(id)), [id]);
  const [name, setName] = useState(spot?.name ?? '');
  const [category, setCategory] = useState<SpotCategory>(spot?.category ?? 'other');
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const mapH = Math.round(winH * 0.4);
  if (!spot) return <Redirect href="/explore" />;

  const save = (n = name, c = category) => updateSpot(spot.id, n, c);
  const here = { lat: spot.lat, lon: spot.lon };

  const onDelete = () =>
    showDialog(t('Delete this spot?'), t('Its XP is removed too.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => {
          deleteSpot(spot.id);
          router.back();
        },
      },
    ]);

  return (
    <View style={s.root}>
      {/* Where the spot is, edge to edge under the status bar. */}
      <RideMap
        segments={[[here, here]]}
        mode="fit"
        style={[s.map, { height: mapH }]}
        fitPadding={{ top: insets.top + 72, right: 32, bottom: OVERLAP + 32, left: 32 }}
        creditBottom={OVERLAP + 6}
      />
      <View style={[s.scrim, { height: insets.top }]} pointerEvents="none" />
      <View style={[s.top, { top: insets.top + space.s }]}>
        <View style={s.round}>
          <IconButton icon="arrow-back" label={t('Back')} onPress={() => router.back()} />
        </View>
        <View style={s.round}>
          <IconButton icon="delete-outline" label={t('Delete spot')} onPress={onDelete} />
        </View>
      </View>

      <ScrollView style={[s.sheet, { top: mapH - OVERLAP }]} contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + space.xl }]}>
        <View style={s.grabber} />
        <View style={{ gap: 4 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            onEndEditing={() => save()}
            style={s.name}
            accessibilityLabel={t('Spot name')}
            maxLength={50}
            returnKeyType="done"
          />
          <Text style={s.meta}>{t('Pinned {date}', { date: rideDate(spot.createdAt) })}</Text>
        </View>

        <Text style={s.section}>{t('Category')}</Text>
        <View style={s.chips}>
          {CATEGORIES.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected: category === c.id }}
              onPress={() => {
                setCategory(c.id);
                save(name, c.id);
              }}
              style={[s.chip, category === c.id && s.chipOn]}
            >
              <Text style={[s.chipText, category === c.id && s.chipTextOn]}>{t(c.label)}</Text>
            </Pressable>
          ))}
        </View>

        <ListGroup>
          <ListItem
            icon="open-in-new"
            label={t('Open in Google Maps')}
            onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lon}`)}
          />
          {spot.rideId !== null ? <ListItem icon="directions-bike" label={t('Ride it was pinned on')} onPress={() => router.push(`/summary/${spot.rideId}`)} /> : null}
        </ListGroup>
      </ScrollView>
    </View>
  );
}

/** How far the sheet overlaps the bottom of the map. */
const OVERLAP = 24;

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    map: { position: 'absolute', top: 0, left: 0, right: 0, borderRadius: 0, borderWidth: 0 },
    scrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg + '99' },
    top: { position: 'absolute', left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between' },
    round: { backgroundColor: colors.surface + 'EE', borderRadius: 24 },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },
    scroll: { paddingHorizontal: space.l, gap: space.l },
    grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: space.s },
    name: { color: colors.text, fontSize: 24, fontWeight: '800', padding: 0 },
    meta: { color: colors.text2, fontSize: 14 },
    section: { color: colors.text, fontSize: 20, fontWeight: '800', marginBottom: -space.s },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
    chip: {
      minHeight: 44,
      paddingHorizontal: space.l,
      borderRadius: 999,
      backgroundColor: colors.surface,
      justifyContent: 'center',
    },
    chipOn: { backgroundColor: colors.fill },
    chipText: { color: colors.text, fontSize: 15, fontWeight: '700' },
    chipTextOn: { color: colors.onFill },
  })
);
