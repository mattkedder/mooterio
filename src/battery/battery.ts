import * as Battery from 'expo-battery';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking } from 'react-native';
import { isSamsung, isXiaomi } from '../report/phone';
import { t } from '../i18n';

/** true = Android may stop recording to save battery. null = unknown. */
export async function isBatteryOptimized(): Promise<boolean | null> {
  return Battery.isBatteryOptimizationEnabledAsync().catch(() => null);
}

/** Where to allow background recording, per phone maker: each hides it somewhere else. */
export function batterySteps(): string[] {
  if (isXiaomi()) return [t('Battery saver → No restrictions'), t('Autostart → On (or Background autostart)')];
  if (isSamsung()) {
    return [
      t('Apps → Mooterio → Battery → Unrestricted'),
      t('Battery → Background usage limits → remove Mooterio from Sleeping apps'),
    ];
  }
  return [t("Apps → Mooterio → Battery → Unrestricted (or \"Don't optimize\")")];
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
