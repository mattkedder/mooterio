import * as Battery from 'expo-battery';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking } from 'react-native';

/** true = Android may stop recording to save battery. null = unknown. */
export async function isBatteryOptimized(): Promise<boolean | null> {
  return Battery.isBatteryOptimizationEnabledAsync().catch(() => null);
}

export async function openBatterySettings() {
  try {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
  } catch {
    await Linking.openSettings();
  }
}

export const SAMSUNG_STEPS = [
  'Apps → Mooterio → Battery → Unrestricted',
  'Battery → Background usage limits → remove Mooterio from Sleeping apps',
];
