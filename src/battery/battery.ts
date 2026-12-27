import * as Battery from 'expo-battery';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking } from 'react-native';
import { isSamsung, isXiaomi } from '../report/phone';

/** true = Android may stop recording to save battery. null = unknown. */
export async function isBatteryOptimized(): Promise<boolean | null> {
  return Battery.isBatteryOptimizationEnabledAsync().catch(() => null);
}

/** Where to allow background recording, per phone maker: each hides it somewhere else. */
export function batterySteps(): string[] {
  if (isXiaomi()) return ['Battery saver → No restrictions', 'Autostart → On (or Background autostart)'];
  if (isSamsung()) {
    return [
      'Apps → Mooterio → Battery → Unrestricted',
      'Battery → Background usage limits → remove Mooterio from Sleeping apps',
    ];
  }
  return ['Apps → Mooterio → Battery → Unrestricted (or "Don\'t optimize")'];
}

export async function openBatterySettings() {
  // On Xiaomi, Redmi and Poco both switches are on the app's own page.
  if (isXiaomi()) {
    await Linking.openSettings();
    return;
  }
  try {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
  } catch {
    await Linking.openSettings();
  }
}
