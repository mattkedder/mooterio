import { View, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../ui/components';
import { colors, useTheme } from '../../ui/theme';
import { t } from '../../i18n';

/** Room for icon and label above the phone's own buttons (the default 49 cut the labels off). */
const BAR_HEIGHT = 60;

/** Selected tab: icon on a soft green pill. */
const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <View
      style={{
        backgroundColor: focused ? colors.soft : 'transparent',
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 3,
      }}
    >
      <Icon name={icon} size={22} color={focused ? colors.onSoft : String(color)} />
    </View>
  ),
});

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  useTheme(); // re-render the tab bar when the theme changes
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        // Same colour as the screens, no top line: the menu blends into the page.
        tabBarStyle: { backgroundColor: colors.bg, borderTopWidth: 0, elevation: 0, height: BAR_HEIGHT + insets.bottom },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.text2,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginBottom: 2 },
        tabBarItemStyle: { paddingTop: 6 },
      }}
    >
      <Tabs.Screen name="index" options={tab(t('Ride'), 'directions-bike')} />
      <Tabs.Screen name="routes" options={tab(t('Routes'), 'route')} />
      <Tabs.Screen name="stats" options={tab(t('Stats'), 'stats')} />
      <Tabs.Screen name="explore" options={tab(t('Explorer'), 'explore')} />
      <Tabs.Screen name="settings" options={tab(t('Settings'), 'settings')} />
    </Tabs>
  );
}
