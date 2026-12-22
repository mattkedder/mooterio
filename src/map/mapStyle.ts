import { TransformRequestManager } from '@maplibre/maplibre-react-native';
import Constants from 'expo-constants';
import { useTheme } from '../ui/theme';
import bright from './styles/bright.json';
import dark from './styles/dark.json';

/**
 * OpenFreeMap styles, bundled so tiles come from the permanent `/planet/latest/` address.
 * The hosted styles use a new dated address every week, which would orphan saved maps.
 */
const STYLES = { dark: JSON.stringify(dark), light: JSON.stringify(bright) };

export function useMapStyle(): string {
  return STYLES[useTheme().name];
}

/** OpenFreeMap asks apps that download maps to identify themselves. Call once at startup. */
export function identifyMapRequests() {
  TransformRequestManager.addHeader({
    id: 'user-agent',
    match: /^https:\/\/tiles\.openfreemap\.org\//,
    name: 'User-Agent',
    value: `Mooterio/${Constants.expoConfig?.version ?? '1'} (Android; +https://mattkedder.github.io/mooterio-app/)`,
  });
}
