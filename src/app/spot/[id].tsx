import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { zoneOf } from '../../explore/engine';
import { CATEGORIES, deleteSpot, getSpot, updateSpot, type SpotCategory } from '../../explore/store';
import { RideMap } from '../../map/RideMap';
import { IconButton, ListGroup, ListItem, SectionLabel } from '../../ui/components';
import { showDialog } from '../../ui/Dialog';
import { rideDate } from '../../ui/format';
import { colors, radius, space, themed } from '../../ui/theme';

/** A pinned spot: name, category, where it is. */
export default function SpotDetail() {
  const s = useS();
  const { id } = useLocalSearchParams<{ id: string }>();
  const spot = useMemo(() => getSpot(Number(id)), [id]);
  const [name, setName] = useState(spot?.name ?? '');
  const [category, setCategory] = useState<SpotCategory>(spot?.category ?? 'other');
  if (!spot) return <Redirect href="/explore" />;

  const save = (n = name, c = category) => updateSpot(spot.id, n, c);
  const zone = zoneOf(spot);
  const here = { lat: spot.lat, lon: spot.lon };

  const onDelete = () =>
    showDialog('Delete this spot?', 'Its XP is removed too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteSpot(spot.id);
          router.back();
        },
      },
    ]);

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon="arrow-back" label="Back" onPress={() => router.back()} />
        <TextInput
          value={name}
          onChangeText={setName}
          onEndEditing={() => save()}
          style={s.name}
          accessibilityLabel="Spot name"
          maxLength={50}
          returnKeyType="done"
        />
        <IconButton icon="delete-outline" label="Delete spot" onPress={onDelete} />
      </View>
      <ScrollView contentContainerStyle={s.scroll}>
        <RideMap segments={[[here, here]]} mode="fit" style={s.map} />
        <Text style={s.meta}>
          Pinned {rideDate(spot.createdAt)}
          {zone ? ` · ${zone.name}` : ''}
        </Text>

        <SectionLabel>Category</SectionLabel>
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
              <Text style={[s.chipText, category === c.id && s.chipTextOn]}>{c.label}</Text>
            </Pressable>
          ))}
        </View>

        <ListGroup>
          <ListItem
            icon="open-in-new"
            label="Open in Google Maps"
            onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lon}`)}
          />
          {spot.rideId !== null ? <ListItem icon="directions-bike" label="Ride it was pinned on" onPress={() => router.push(`/summary/${spot.rideId}`)} /> : null}
        </ListGroup>
      </ScrollView>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingTop: space.s },
    name: { flex: 1, color: colors.text, fontSize: 22, fontWeight: '800', padding: 0 },
    scroll: { padding: space.l, gap: space.m },
    map: { height: 220 },
    meta: { color: colors.text2, fontSize: 14 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
    chip: {
      minHeight: 44,
      paddingHorizontal: space.m,
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      justifyContent: 'center',
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { color: colors.text, fontSize: 15, fontWeight: '700' },
    chipTextOn: { color: colors.onPrimary },
  })
);
