import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { parseGpx } from '../../route/route';
import { getActiveRouteId, listRoutes, saveRoute, type SavedRoute } from '../../route/routes';
import { starterRoutes, type StarterRoute } from '../../sample/starterRoutes';
import { useUnits } from '../../settings/store';
import { Icon, ListGroup, ListItem, SectionLabel, Title } from '../../ui/components';
import { distanceUnit, distanceValue } from '../../ui/format';
import { colors, space, themed } from '../../ui/theme';
import { showDialog } from '../../ui/Dialog';
import { t } from '../../i18n';

const followed = (on: boolean, distance: string) => (on ? t('Following · {distance}', { distance }) : distance);

export default function Routes() {
  const s = useS();
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [units] = useUnits();

  useFocusEffect(
    useCallback(() => {
      setRoutes(listRoutes());
      setActiveId(getActiveRouteId());
    }, [])
  );

  const onImport = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets[0]) return;
      const asset = res.assets[0];
      const { name, points } = parseGpx(await new File(asset.uri).text());
      if (points.length < 2) {
        showDialog(t('No route in this file'), t('Choose a GPX file with a track or route.'));
        return;
      }
      const fallback = asset.name.replace(/\.gpx$/i, '');
      const id = saveRoute(name || fallback, 'gpx', points);
      router.push(`/route/${id}`);
    } catch (e) {
      showDialog(t('Could not import GPX'), String(e));
    }
  };

  const starters = starterRoutes(routes.map((r) => r.name));
  const onStarter = (r: StarterRoute) => {
    // A quick second tap must not save it twice.
    const saved = listRoutes().find((x) => x.name === r.name);
    router.push(`/route/${saved?.id ?? saveRoute(r.name, 'gpx', r.points)}`);
  };

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Title>{t('Routes')}</Title>

        <View style={s.actions}>
          <Pressable
            style={({ pressed }) => [s.action, pressed && s.pressed]}
            onPress={() => router.push('/route/plan')}
            accessibilityRole="button"
            accessibilityLabel={t('Plan a route')}
          >
            <View style={[s.actionIcon, { backgroundColor: colors.fill }]}>
              <Icon name="map-pin" size={24} color={colors.onFill} />
            </View>
            <Text style={s.actionText}>{t('Plan a route')}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [s.action, pressed && s.pressed]}
            onPress={onImport}
            accessibilityRole="button"
            accessibilityLabel={t('Import GPX')}
          >
            <View style={s.actionIcon}>
              <Icon name="file-up" size={24} color={colors.onSoft} />
            </View>
            <Text style={s.actionText}>{t('Import GPX')}</Text>
          </Pressable>
        </View>

        {routes.length ? (
          <>
            <SectionLabel>{t('Saved')}</SectionLabel>
            <ListGroup>
              {routes.map((r) => (
                <ListItem
                  key={r.id}
                  icon={r.id === activeId ? 'navigation' : 'route'}
                  label={r.name}
                  value={followed(r.id === activeId, `${distanceValue(r.lengthM, units)} ${distanceUnit(units)}`)}
                  valueTone={r.id === activeId ? 'good' : undefined}
                  onPress={() => router.push(`/route/${r.id}`)}
                />
              ))}
            </ListGroup>
          </>
        ) : (
          <View style={s.empty}>
            <Icon name="route" size={40} color={colors.text2} />
            <Text style={s.emptyText}>{t('No routes yet')}</Text>
          </View>
        )}

        {starters.length ? (
          <>
            <SectionLabel>{t('Try a route')}</SectionLabel>
            <ListGroup>
              {starters.map((r) => (
                <ListItem
                  key={r.name}
                  icon="route"
                  label={r.name}
                  value={`${distanceValue(r.lengthM, units)} ${distanceUnit(units)}`}
                  onPress={() => onStarter(r)}
                />
              ))}
            </ListGroup>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.l, paddingTop: space.l + space.s, gap: space.l },
  actions: { flexDirection: 'row', gap: space.m },
  action: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: space.l, gap: space.m },
  pressed: { opacity: 0.7 },
  actionIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: colors.text, fontSize: 17, fontWeight: '800' },
  empty: { alignItems: 'center', gap: space.s, paddingVertical: space.xl },
  emptyText: { color: colors.text2, fontSize: 16, fontWeight: '600' },
})
);
