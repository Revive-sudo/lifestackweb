import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ComponentProps } from 'react';
import { type ColorValue, useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

type TabIconName = ComponentProps<typeof SymbolView>['name'];

type TabIconProps = {
  color: ColorValue;
  name: TabIconName;
  size: number;
};

function TabIcon({ color, name, size }: TabIconProps) {
  return <SymbolView name={name} size={size} tintColor={color} />;
}

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' ? 'light' : scheme];

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
        },
      }}>
      <Tabs.Screen name="index" options={{ href: null }} />
      <Tabs.Screen
        name="today"
        options={{
          title: 'Today',
          tabBarIcon: ({ color, size }) => (
            <TabIcon color={color} size={size} name={{ ios: 'house.fill', android: 'home', web: 'home' }} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Organize',
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              color={color}
              size={size}
              name={{ ios: 'checklist', android: 'checklist', web: 'checklist' }}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              color={color}
              size={size}
              name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="sign-out"
        options={{
          title: 'Sign out',
          tabBarIcon: ({ color, size }) => (
            <TabIcon color={color} size={size} name={{ ios: 'person.crop.circle', android: 'person', web: 'person' }} />
          ),
        }}
      />
    </Tabs>
  );
}
