import { router, Stack } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Appearance, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { applyLangPref, getLangPref, phoneLocale, saveLangPref, type LangPref } from '../i18n/pref';
import '../db/database';
import { identifyMapRequests } from '../map/mapStyle';
import { askForPlan } from '../plan/store';
import { checkLastRun } from '../report/lastRun';
import { Intro } from '../ui/Brand';
import { DialogHost, showDialog } from '../ui/Dialog';
import {
  applyTheme,
  colors,
  getThemePref,
  resolveTheme,
  saveThemePref,
  ThemeContext,
  type ThemePref,
  type ThemeState,
} from '../ui/theme';
import { t } from '../i18n';

// Demo build only: fill the app with sample rides for screenshots.
if (process.env.EXPO_PUBLIC_DEMO === '1') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../demo/seed').seedDemo();
}

// Before any map loads: a map that closed the app last time stays off.
const lastRun = checkLastRun();
identifyMapRequests();

// Keep the native splash until the first frame, then hand over to the animated intro.
SplashScreen.preventAutoHideAsync().catch(() => {});
// Portrait everywhere; the ride screen unlocks rotation while it is open.
ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});

let asked = false;
function askAboutCrash() {
  if (asked || !(lastRun.crashed || lastRun.mapTurnedOff)) return;
  asked = true;
  showDialog(
    t('Mooterio closed unexpectedly'),
    lastRun.mapTurnedOff
      ? t('The map may be the cause, so it is off for now. Rides still record. You can turn it back on in Settings.')
      : t('Sorry about that. Your recorded rides are safe. A short report helps to fix it.'),
    [
      { text: t('Report problem'), onPress: () => router.push('/report') },
      { text: t('Not now'), style: 'cancel' },
    ]
  );
}

export default function RootLayout() {
  const [introDone, setIntroDone] = useState(false);
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  const finishIntro = useCallback(() => {
    setIntroDone(true);
    // No goal yet: a new rider answers a few questions, others get a popup inviting them to.
    // Not on top of a crash notice: one question at a time.
    if (lastRun.crashed || lastRun.mapTurnedOff) askAboutCrash();
    else askForPlan();
  }, []);

  // Theme: saved preference, following the phone when set to automatic.
  const [pref, setPrefState] = useState<ThemePref>(getThemePref);
  const [scheme, setScheme] = useState(() => Appearance.getColorScheme());
  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => setScheme(colorScheme));
    return () => sub.remove();
  }, []);
  const setPref = useCallback((p: ThemePref) => {
    saveThemePref(p);
    setPrefState(p);
  }, []);
  // Language: chosen in Settings, otherwise the phone's (which can change while the app is in the background).
  const [langPref, setLangPrefState] = useState<LangPref>(getLangPref);
  const [phone, setPhone] = useState(phoneLocale);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setPhone(phoneLocale()));
    return () => sub.remove();
  }, []);
  const setLangPref = useCallback((p: LangPref) => {
    saveLangPref(p);
    setLangPrefState(p);
  }, []);
  const theme = useMemo<ThemeState>(() => {
    const name = resolveTheme(pref);
    // `scheme` only matters for 'auto'; resolveTheme reads it from Appearance.
    void scheme;
    return { name, version: applyTheme(name), pref, setPref, lang: applyLangPref(langPref, phone), langPref, setLangPref };
  }, [pref, scheme, setPref, langPref, phone, setLangPref]);

  return (
    <ThemeContext.Provider value={theme}>
      <SafeAreaProvider>
        <StatusBar style={theme.name === 'light' ? 'dark' : 'light'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            animation: 'fade',
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="ride" options={{ gestureEnabled: false }} />
          <Stack.Screen name="battery" options={{ presentation: 'modal' }} />
          <Stack.Screen name="weight" options={{ presentation: 'modal' }} />
          <Stack.Screen name="plan" options={{ gestureEnabled: false }} />
          <Stack.Screen name="summary/[id]" />
          <Stack.Screen name="route/plan" />
          <Stack.Screen name="route/[id]" />
          <Stack.Screen name="share/[id]" />
          <Stack.Screen name="spot/[id]" />
          <Stack.Screen name="squares" />
          <Stack.Screen name="levels" />
          <Stack.Screen name="report" options={{ presentation: 'modal' }} />
        </Stack>
        <DialogHost />
      {introDone ? null : <Intro onDone={finishIntro} />}
      </SafeAreaProvider>
    </ThemeContext.Provider>
  );
}
