import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isBatteryOptimized } from '../../battery/battery';
import { importBackup, pickBackup, previewImport, saveBackupToFolder, shareBackup } from '../../backup/backup';
import { chooseExportFolder, folderLabel, getExportFolder } from '../../connect/export';
import { connectStrava, disconnectStrava, stravaConfigured, useStravaAthlete } from '../../connect/strava';
import { deleteAllRides, listSavedRides } from '../../db/rides';
import { getGoalM, getHeightCm,
  getWeightKg, useRideMap, useRideScreenOn, useUnits } from '../../settings/store';
import { setMapOn, useMapOn } from '../../map/mapGuard';
import { bmi } from '../../plan/body';
import { isCurrent, planYear, wholeDistance } from '../../plan/plan';
import { usePlan } from '../../plan/store';
import { pickGoal } from '../../ui/GoalCard';
import { distanceUnit, distanceValue } from '../../ui/format';
import { ListGroup, ListItem, SectionLabel, Title } from '../../ui/components';
import { colors, space, themed, useTheme } from '../../ui/theme';
import { showDialog } from '../../ui/Dialog';
import { getLang, t } from '../../i18n';

const LANG_NAME = { id: 'Indonesia', en: 'English' };

export default function Settings() {
  const s = useS();
  const [athlete, reloadStrava] = useStravaAthlete();
  const [stravaBusy, setStravaBusy] = useState(false);
  const [folder, setFolder] = useState(() => getExportFolder());
  const [goalM, setGoal] = useState(() => getGoalM());
  const onStrava = () => {
    if (stravaBusy) return;
    if (athlete) {
      showDialog(t('Disconnect Strava?'), t("Mooterio will stop uploading to {name}'s Strava. Rides already on Strava stay there.", { name: athlete }), [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Disconnect'), style: 'destructive', onPress: () => disconnectStrava().then(reloadStrava) },
      ]);
      return;
    }
    if (!stravaConfigured()) {
      showDialog(
        'Strava',
        t("On a ride, tap Strava: Mooterio saves the GPX to your ride files folder and opens strava.com's upload page, where you pick the file. Works with a free Strava account.")
      );
      return;
    }
    setStravaBusy(true);
    connectStrava()
      .then((name) => {
        reloadStrava();
        if (name) showDialog(t('Strava connected'), t("Rides can now be uploaded to {name}'s Strava with one tap.", { name }));
      })
      .catch((e) => showDialog(t('Could not connect Strava'), e instanceof Error ? e.message : String(e)))
      .finally(() => setStravaBusy(false));
  };
  const [units, setUnits] = useUnits();
  const [weightKg, setWeightKg] = useState<number | null>(getWeightKg);
  const [heightCm, setHeightCm] = useState<number | null>(getHeightCm);
  const bodyIndex = bmi(weightKg, heightCm);
  const [optimized, setOptimized] = useState<boolean | null>(null);
  const { pref, setPref, langPref, setLangPref } = useTheme();
  const mapOn = useMapOn();
  const [planNow] = useState(() => Date.now());
  const savedPlan = usePlan();
  const plan = savedPlan && isCurrent(savedPlan, planNow) ? savedPlan : null;
  const [rideMap, setRideMap] = useRideMap();
  const [rideScreenOn, setRideScreenOn] = useRideScreenOn();

  useFocusEffect(
    useCallback(() => {
      const check = () => isBatteryOptimized().then(setOptimized);
      check();
      setWeightKg(getWeightKg()); // refresh after editing on the weight screen
      setHeightCm(getHeightCm());
      const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
      return () => sub.remove();
    }, [])
  );

  const onUnits = () =>
    showDialog(t('Units'), undefined, [
      { text: t('Metric (km, km/h)'), onPress: () => setUnits('metric') },
      { text: t('Imperial (mi, mph)'), onPress: () => setUnits('imperial') },
      { text: t('Cancel'), style: 'cancel' },
    ]);

  const onTheme = () =>
    showDialog(t('Theme'), undefined, [
      { text: t('Dark'), onPress: () => setPref('dark') },
      { text: t('Light (high contrast)'), onPress: () => setPref('light') },
      { text: t('Automatic (follow phone)'), onPress: () => setPref('auto') },
      { text: t('Cancel'), style: 'cancel' },
    ]);

  // Language names stay in their own language, so anyone can find theirs.
  const onLanguage = () =>
    showDialog(t('Language'), undefined, [
      { text: t('Automatic (follow phone)'), onPress: () => setLangPref('auto') },
      { text: LANG_NAME.id, onPress: () => setLangPref('id') },
      { text: LANG_NAME.en, onPress: () => setLangPref('en') },
      { text: t('Cancel'), style: 'cancel' },
    ]);

  const [busy, setBusy] = useState(false);
  const fail = (title: string) => (e: unknown) => showDialog(title, e instanceof Error ? e.message : String(e));

  const onExport = () =>
    showDialog(
      t('Back up your rides'),
      t('Saves every ride, route, spot and your settings in one file. Keep it somewhere safe, like Google Drive, to restore after reinstalling or on a new phone.'),
      [
        {
          text: t('Save to folder'),
          onPress: () => {
            setBusy(true);
            saveBackupToFolder()
              .then((r) => {
                if (r) {
                  setFolder(r.folder);
                  showDialog(t('Backup saved'), t('{file}\nin {folder}', { file: r.name, folder: folderLabel(r.folder) }));
                }
              })
              .catch(fail(t('Could not save the backup')))
              .finally(() => setBusy(false));
          },
        },
        {
          text: t('Share…'),
          onPress: () => {
            setBusy(true);
            shareBackup()
              .catch(fail(t('Could not share the backup')))
              .finally(() => setBusy(false));
          },
        },
        { text: t('Cancel'), style: 'cancel' },
      ]
    );

  const onImport = () => {
    setBusy(true);
    pickBackup()
      .then((b) => {
        if (!b) return;
        const plan = previewImport(b);
        const n = plan.rides.length + plan.routes.length + plan.spots.length;
        if (n === 0) {
          showDialog(t('Already up to date'), t('Everything in this backup is already on this phone.'));
          return;
        }
        const parts = [
          plan.rides.length ? t(plan.rides.length === 1 ? '{n} ride' : '{n} rides', { n: plan.rides.length }) : '',
          plan.routes.length ? t(plan.routes.length === 1 ? '{n} route' : '{n} routes', { n: plan.routes.length }) : '',
          plan.spots.length ? t(plan.spots.length === 1 ? '{n} spot' : '{n} spots', { n: plan.spots.length }) : '',
        ].filter(Boolean);
        const skipped = plan.skipped ? ` ${t(plan.skipped === 1 ? '{n} ride is already here and stays as it is.' : '{n} rides are already here and stay as they are.', { n: plan.skipped })}` : '';
        showDialog(t('Restore backup?'), t('Adds {items} to this phone. Nothing here is deleted.', { items: parts.join(', ') }) + skipped, [
          { text: t('Cancel'), style: 'cancel' },
          {
            text: t('Restore'),
            onPress: () => {
              try {
                const r = importBackup(b);
                showDialog(t('Backup restored'), t(r.rides === 1 ? '{n} ride added.' : '{n} rides added.', { n: r.rides }));
              } catch (e) {
                fail(t('Could not restore the backup'))(e);
              }
            },
          },
        ]);
      })
      .catch(fail(t('Could not read the backup')))
      .finally(() => setBusy(false));
  };

  const onDeleteAll = () => {
    const n = listSavedRides().length;
    if (n === 0) {
      showDialog(t('No rides to delete'));
      return;
    }
    showDialog(t('Delete all {n} rides?', { n }), t('This cannot be undone. Rides already shared elsewhere are not affected.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Delete all'), style: 'destructive', onPress: deleteAllRides },
    ]);
  };

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Title>{t('Settings')}</Title>

        <SectionLabel>{t('Display')}</SectionLabel>
        <ListGroup>
          <ListItem
            icon="languages"
            label={t('Language')}
            value={langPref === 'auto' ? `${t('Automatic')} · ${LANG_NAME[getLang()]}` : LANG_NAME[langPref]}
            onPress={onLanguage}
          />
          <ListItem
            icon="theme"
            label={t('Theme')}
            value={pref === 'dark' ? t('Dark') : pref === 'light' ? t('Light') : t('Automatic')}
            onPress={onTheme}
          />
          <ListItem
            icon="map-pin"
            label={t('All maps')}
            value={mapOn ? t('On') : t('Off')}
            valueTone={mapOn ? undefined : 'warning'}
            onPress={() => setMapOn(!mapOn)}
          />
        </ListGroup>

        <SectionLabel>{t('Save battery')}</SectionLabel>
        <ListGroup>
          <ListItem
            icon="map-pin"
            label={t('Map while riding')}
            value={rideMap ? t('On') : t('Off')}
            valueTone={rideMap ? undefined : 'good'}
            onPress={() => setRideMap(!rideMap)}
          />
          <ListItem
            icon="battery-std"
            label={t('Screen while riding')}
            value={rideScreenOn ? t('Always on') : t('Can turn off')}
            valueTone={rideScreenOn ? undefined : 'good'}
            onPress={() => setRideScreenOn(!rideScreenOn)}
          />
        </ListGroup>

        <SectionLabel>{t('Recording')}</SectionLabel>
        <ListGroup>
          <ListItem
            icon={optimized ? 'battery-alert' : 'battery-full'}
            tone={optimized ? 'warning' : undefined}
            label={t('Battery')}
            value={optimized === null ? '—' : optimized ? t('Saving on') : t('Unrestricted')}
            valueTone={optimized ? 'warning' : undefined}
            onPress={() => router.push('/battery?from=settings')}
          />
        </ListGroup>

        <SectionLabel>{t('Profile')}</SectionLabel>
        <ListGroup>
          <ListItem
            icon="trophy"
            label={t('{year} plan', { year: plan?.year ?? planYear(planNow) })}
            value={plan ? wholeDistance(plan.yearM, units) : t('Not set')}
            onPress={() => router.push('/plan?from=settings')}
          />
          <ListItem
            icon="monitor-weight"
            label={t('Height and weight')}
            value={
              [heightCm !== null ? `${heightCm} cm` : null, weightKg !== null ? `${weightKg} kg` : null, bodyIndex !== null ? t('BMI {n}', { n: bodyIndex.toFixed(1) }) : null]
                .filter(Boolean)
                .join(' · ') || t('Not set')
            }
            onPress={() => router.push('/weight')}
          />
          <ListItem
            icon="trophy"
            label={t('Weekly goal')}
            value={goalM ? `${distanceValue(goalM, units)} ${distanceUnit(units)}` : t('Not set')}
            onPress={() => pickGoal(units, setGoal)}
          />
        </ListGroup>

        <SectionLabel>{t('Connected apps')}</SectionLabel>
        <ListGroup>
          <ListItem
            icon="upload"
            label="Strava"
            logo="strava"
            value={stravaBusy ? '…' : athlete ? `✓ ${athlete}` : stravaConfigured() ? t('Connect') : t('Via strava.com')}
            valueTone={athlete ? 'good' : undefined}
            onPress={onStrava}
          />
          <ListItem
            icon="file-download"
            label="Komoot"
            logo="komoot"
            value={t('Via komoot.com')}
            onPress={() =>
              showDialog(
                'Komoot',
                t("On a ride, tap Komoot: Mooterio saves the GPX to your ride files folder and opens komoot.com's upload page, where you pick the file and import it as a completed activity.")
              )
            }
          />
          <ListItem
            icon="file-download"
            label={t('Ride files folder')}
            value={folderLabel(folder) ?? t('Not chosen')}
            onPress={() => chooseExportFolder().then((u) => u && setFolder(u))}
          />
        </ListGroup>

        <SectionLabel>{t('Local data')}</SectionLabel>
        <ListGroup>
          <ListItem
            icon="straighten"
            label={t('Units')}
            value={units === 'metric' ? t('Metric (km, km/h)') : t('Imperial (mi, mph)')}
            onPress={onUnits}
          />
          <ListItem icon="storage" label={t('Data storage')} value={t('On this device')} />
          <ListItem icon="backup" label={t('Back up rides')} onPress={busy ? undefined : onExport} />
          <ListItem icon="restore" label={t('Restore backup')} onPress={busy ? undefined : onImport} />
          <ListItem icon="delete-outline" tone="error" label={t('Delete all rides')} onPress={onDeleteAll} />
        </ListGroup>

        <SectionLabel>{t('Help')}</SectionLabel>
        <ListGroup>
          <ListItem icon="triangle-alert" label={t('Report a problem')} onPress={() => router.push('/report')} />
        </ListGroup>

        <Text style={s.version}>Mooterio {Constants.expoConfig?.version ?? ''}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.l, paddingTop: space.l + space.s, gap: space.m, paddingBottom: space.xl * 2 },
  version: { color: colors.text2, textAlign: 'center', marginTop: space.xl, fontSize: 13 },
})
);
