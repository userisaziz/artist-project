import { Tabs } from 'expo-router/js-tabs';
import { useTheme } from '../../../src/core/theme/theme-provider';
import { TabIcon } from '../../../src/components/common/TabIcon';
import { TabBarButton } from '../../../src/components/common/TabBarButton';
import type { TabIconName } from '../../../src/components/common/TabIcon';
import { useUnreadCount } from '../../../src/hooks/notifications/notifications';
import { tabBadge } from '../../../src/utils/common/badge';

const TABS: { name: string; title: string; icon: TabIconName }[] = [
  { name: 'home', title: 'Home', icon: 'home' },
  { name: 'explore', title: 'Explore', icon: 'explore' },
  { name: 'feed', title: 'Feed', icon: 'feed' },
  { name: 'shop', title: 'Shop', icon: 'shop' },
  { name: 'profile', title: 'Profile', icon: 'profile' },
];

// Spec §2: Home, Explore, Bookings, Profile. Feed and Shop come in later increments.
export default function CustomerTabs() {
  const theme = useTheme();
  // Unread notifications badge Profile, where Notifications lives. The count polls while the app is open, and a push
  // refreshes it.
  const unread = useUnreadCount().data ?? 0;
  const badges: Record<string, number> = { profile: unread };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        freezeOnBlur: true, // a tab out of sight stops re-rendering (clock ticks, polls) while another is in use
        tabBarActiveTintColor: theme.colors.brand,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.separator },
        tabBarLabelStyle: { fontFamily: theme.typography.label.fontFamily, fontSize: 10.5 },
        tabBarBadgeStyle: { backgroundColor: theme.colors.brand, color: theme.colors.textOnBrand, fontFamily: theme.typography.label.fontFamily },
        tabBarButton: (props) => <TabBarButton {...props} />,
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarBadge: tabBadge(badges[t.name] ?? 0),
            tabBarAccessibilityLabel: badges[t.name] ? `${t.title} tab, ${badges[t.name]} new` : `${t.title} tab`,
            tabBarIcon: ({ color }) => <TabIcon name={t.icon} color={color} />,
          }}
        />
      ))}
      {/* Bookings live under Profile → My bookings, as in the design; the route stays, off the tab bar. */}
      <Tabs.Screen name="bookings" options={{ href: null }} />
    </Tabs>
  );
}
