import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { Icon, type IconName } from '../../ui/components';
import { colors, useTheme } from '../../ui/theme';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color }: { color: ColorValue }) => <Icon name={icon} color={String(color)} />,
});

export default function TabsLayout() {
  useTheme(); // re-render the tab bar when the theme changes
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.text2,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginBottom: 2 },
        tabBarItemStyle: { paddingTop: 4 },
      }}
    >
      <Tabs.Screen name="index" options={tab('Ride', 'directions-bike')} />
      <Tabs.Screen name="routes" options={tab('Routes', 'route')} />
      <Tabs.Screen name="stats" options={tab('Stats', 'stats')} />
      <Tabs.Screen name="explore" options={tab('Explorer', 'explore')} />
      <Tabs.Screen name="settings" options={tab('Settings', 'settings')} />
    </Tabs>
  );
}
