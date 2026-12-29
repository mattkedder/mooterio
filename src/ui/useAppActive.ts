import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const subscribe = (listener: () => void) => {
  const sub = AppState.addEventListener('change', listener);
  return () => sub.remove();
};
const isActive = () => AppState.currentState === 'active';

/**
 * true while the app is on screen; false with the screen off or the app in the background.
 * Screens use it to stop timers nobody can see: a ride keeps recording in the location task.
 */
export const useAppActive = () => useSyncExternalStore(subscribe, isActive);
