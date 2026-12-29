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
import { planYear, wholeDistance } from '../../plan/plan';
import { usePlan } from '../../plan/store';
import { pickGoal } from '../../ui/GoalCard';
import { distanceUnit, distanceValue } from '../../ui/format';
import { ListGroup, ListItem, SectionLabel, Title } from '../../ui/components';
import { colors, space, themed, useTheme } from '../../ui/theme';
import { showDialog } from '../../ui/Dialog';

export default function Settings() {
  const s = useS();
  const [athlete, reloadStrava] = useStravaAthlete();
  const [stravaBusy, setStravaBusy] = useState(false);
  const [folder, setFolder] = useState(() => getExportFolder());
  const [goalM, setGoal] = useState(() => getGoalM());
  const onStrava = () => {
    if (stravaBusy) return;
    if (athlete) {
      showDialog('Disconnect Strava?', `Mooterio will stop uploading to ${athlete}'s Strava. Rides already on Strava stay there.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => disconnectStrava().then(reloadStrava) },
      ]);
      return;
    }
    if (!stravaConfigured()) {
      showDialog(
        'Strava',
        'On a ride, tap Strava: Mooterio saves the GPX to your ride files folder and opens strava.com\'s upload page, where you pick the file. Works with a free Strava account.'
      );
      return;
    }
    setStravaBusy(true);
    connectStrava()
      .then((name) => {
        reloadStrava();
        if (name) showDialog('Strava connected', `Rides can now be uploaded to ${name}'s Strava with one tap.`);
      })
      .catch((e) => showDialog('Could not connect Strava', e instanceof Error ? e.message : String(e)))
      .finally(() => setStravaBusy(false));
  };
  const [units, setUnits] = useUnits();
  const [weightKg, setWeightKg] = useState<number | null>(getWeightKg);
  const [heightCm, setHeightCm] = useState<number | null>(getHeightCm);
  const bodyIndex = bmi(weightKg, heightCm);
  const [optimized, setOptimized] = useState<boolean | null>(null);
  const { pref, setPref } = useTheme();
  const mapOn = useMapOn();
  const plan = usePlan();
  const [planNow] = useState(() => Date.now());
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
    showDialog('Units', undefined, [
      { text: 'Metric (km, km/h)', onPress: () => setUnits('metric') },
      { text: 'Imperial (mi, mph)', onPress: () => setUnits('imperial') },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const onTheme = () =>
    showDialog('Theme', undefined, [
      { text: 'Dark', onPress: () => setPref('dark') },
      { text: 'Light (high contrast)', onPress: () => setPref('light') },
      { text: 'Automatic (follow phone)', onPress: () => setPref('auto') },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const [busy, setBusy] = useState(false);
  const fail = (title: string) => (e: unknown) => showDialog(title, e instanceof Error ? e.message : String(e));

  const onExport = () =>
    showDialog(
      'Back up your rides',
      'Saves every ride, route, spot and your settings in one file. Keep it somewhere safe, like Google Drive, to restore after reinstalling or on a new phone.',
      [
        {
          text: 'Save to folder',
          onPress: () => {
            setBusy(true);
            saveBackupToFolder()
              .then((r) => {
                if (r) {
                  setFolder(r.folder);
                  showDialog('Backup saved', `${r.name}\nin ${folderLabel(r.folder)}`);
                }
              })
              .catch(fail('Could not save the backup'))
              .finally(() => setBusy(false));
          },
        },
        {
          text: 'Share…',
          onPress: () => {
            setBusy(true);
            shareBackup()
              .catch(fail('Could not share the backup'))
              .finally(() => setBusy(false));
          },
        },
        { text: 'Cancel', style: 'cancel' },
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
          showDialog('Already up to date', 'Everything in this backup is already on this phone.');
          return;
        }
        const parts = [
          plan.rides.length ? `${plan.rides.length} ride${plan.rides.length === 1 ? '' : 's'}` : '',
          plan.routes.length ? `${plan.routes.length} route${plan.routes.length === 1 ? '' : 's'}` : '',
          plan.spots.length ? `${plan.spots.length} spot${plan.spots.length === 1 ? '' : 's'}` : '',
        ].filter(Boolean);
        const skipped = plan.skipped ? ` ${plan.skipped} ride${plan.skipped === 1 ? ' is' : 's are'} already here and stay as they are.` : '';
        showDialog('Restore backup?', `Adds ${parts.join(', ')} to this phone. Nothing here is deleted.${skipped}`, [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore',
            onPress: () => {
              try {
                const r = importBackup(b);
                showDialog('Backup restored', `${r.rides} ride${r.rides === 1 ? '' : 's'} added.`);
              } catch (e) {
                fail('Could not restore the backup')(e);
              }
            },
          },
        ]);
      })
      .catch(fail('Could not read the backup'))
      .finally(() => setBusy(false));
  };

  const onDeleteAll = () => {
    const n = listSavedRides().length;
    if (n === 0) {
      showDialog('No rides to delete');
      return;
    }
    showDialog(`Delete all ${n} rides?`, 'This cannot be undone. Rides already shared elsewhere are not affected.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete all', style: 'destructive', onPress: deleteAllRides },
    ]);
  };

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Title>Settings</Title>

        <SectionLabel>Display</SectionLabel>
        <ListGroup>
          <ListItem
            icon="theme"
            label="Theme"
            value={pref === 'dark' ? 'Dark' : pref === 'light' ? 'Light' : 'Automatic'}
            onPress={onTheme}
          />
          <ListItem
            icon="map-pin"
            label="Map"
            value={mapOn ? 'On' : 'Off'}
            valueTone={mapOn ? undefined : 'warning'}
            onPress={() => setMapOn(!mapOn)}
          />
        </ListGroup>

        <SectionLabel>Save battery</SectionLabel>
        <ListGroup>
          <ListItem
            icon="map-pin"
            label="Map while riding"
            value={rideMap ? 'On' : 'Off'}
            valueTone={rideMap ? undefined : 'good'}
            onPress={() => setRideMap(!rideMap)}
          />
          <ListItem
            icon="battery-std"
            label="Screen while riding"
            value={rideScreenOn ? 'Always on' : 'Can turn off'}
            valueTone={rideScreenOn ? undefined : 'good'}
            onPress={() => setRideScreenOn(!rideScreenOn)}
          />
        </ListGroup>

        <SectionLabel>Recording</SectionLabel>
        <ListGroup>
          <ListItem
            icon={optimized ? 'battery-alert' : 'battery-full'}
            tone={optimized ? 'warning' : undefined}
            label="Battery"
            value={optimized === null ? '—' : optimized ? 'Saving on' : 'Unrestricted'}
            valueTone={optimized ? 'warning' : undefined}
            onPress={() => router.push('/battery?from=settings')}
          />
        </ListGroup>

        <SectionLabel>Profile</SectionLabel>
        <ListGroup>
          <ListItem
            icon="trophy"
            label={`${plan?.year ?? planYear(planNow)} plan`}
            value={plan ? wholeDistance(plan.yearM, units) : 'Not set'}
            onPress={() => router.push('/plan?from=settings')}
          />
          <ListItem
            icon="monitor-weight"
            label="Height and weight"
            value={
              [heightCm !== null ? `${heightCm} cm` : null, weightKg !== null ? `${weightKg} kg` : null, bodyIndex !== null ? `BMI ${bodyIndex.toFixed(1)}` : null]
                .filter(Boolean)
                .join(' · ') || 'Not set'
            }
            onPress={() => router.push('/weight')}
          />
          <ListItem
            icon="trophy"
            label="Weekly goal"
            value={goalM ? `${distanceValue(goalM, units)} ${distanceUnit(units)}` : 'Not set'}
            onPress={() => pickGoal(units, setGoal)}
          />
        </ListGroup>

        <SectionLabel>Connected apps</SectionLabel>
        <ListGroup>
          <ListItem
            icon="upload"
            label="Strava"
            logo="strava"
            value={stravaBusy ? '…' : athlete ? `✓ ${athlete}` : stravaConfigured() ? 'Connect' : 'Via strava.com'}
            valueTone={athlete ? 'good' : undefined}
            onPress={onStrava}
          />
          <ListItem
            icon="file-download"
            label="Komoot"
            logo="komoot"
            value="Via komoot.com"
            onPress={() =>
              showDialog(
                'Komoot',
                'On a ride, tap Komoot: Mooterio saves the GPX to your ride files folder and opens komoot.com\'s upload page, where you pick the file and import it as a completed activity.'
              )
            }
          />
          <ListItem
            icon="file-download"
            label="Ride files folder"
            value={folderLabel(folder) ?? 'Not chosen'}
            onPress={() => chooseExportFolder().then((u) => u && setFolder(u))}
          />
        </ListGroup>

        <SectionLabel>Local data</SectionLabel>
        <ListGroup>
          <ListItem
            icon="straighten"
            label="Units"
            value={units === 'metric' ? 'Metric (km, km/h)' : 'Imperial (mi, mph)'}
            onPress={onUnits}
          />
          <ListItem icon="storage" label="Data storage" value="On this device" />
          <ListItem icon="backup" label="Back up rides" onPress={busy ? undefined : onExport} />
          <ListItem icon="restore" label="Restore backup" onPress={busy ? undefined : onImport} />
          <ListItem icon="delete-outline" tone="error" label="Delete all rides" onPress={onDeleteAll} />
        </ListGroup>

        <SectionLabel>Help</SectionLabel>
        <ListGroup>
          <ListItem icon="triangle-alert" label="Report a problem" onPress={() => router.push('/report')} />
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
