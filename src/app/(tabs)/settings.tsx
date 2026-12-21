import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isBatteryOptimized } from '../../battery/battery';
import { chooseExportFolder, folderLabel, getExportFolder } from '../../connect/export';
import { connectStrava, disconnectStrava, stravaConfigured, useStravaAthlete } from '../../connect/strava';
import { deleteAllRides, listSavedRides } from '../../db/rides';
import { getGoalM, getWeightKg, useUnits } from '../../settings/store';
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
  const [optimized, setOptimized] = useState<boolean | null>(null);
  const { pref, setPref } = useTheme();

  useFocusEffect(
    useCallback(() => {
      const check = () => isBatteryOptimized().then(setOptimized);
      check();
      setWeightKg(getWeightKg()); // refresh after editing on the weight screen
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
            icon="monitor-weight"
            label="Body weight"
            value={weightKg !== null ? `${weightKg} kg` : 'Not set'}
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
          <ListItem icon="delete-outline" tone="error" label="Delete all rides" onPress={onDeleteAll} />
        </ListGroup>

        <Text style={s.version}>Mooterio {Constants.expoConfig?.version ?? ''} · v0.1</Text>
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
