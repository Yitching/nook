import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { Icon, type ICONS } from '../../ui/art';
import { Txt } from '../../ui/kit';

const TABS: Record<string, { label: string; icon: keyof typeof ICONS }> = {
  index: { label: 'Today', icon: 'today' },
  stock: { label: 'Stock', icon: 'stock' },
  lists: { label: 'Lists', icon: 'lists' },
  chores: { label: 'Chores', icon: 'chores' },
  home: { label: 'Home', icon: 'home' },
};

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        backgroundColor: c.surface,
        borderTopWidth: Math.max(theme.shape.borderWidth, 1),
        borderTopColor: c.line,
        paddingTop: 8,
        paddingBottom: Math.max(insets.bottom, 12),
      }}
    >
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        const color = focused ? c.link : c.muted;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            onPress={() => {
              if (!focused) navigateToTab(route.key);
            }}
            style={{ flex: 1, alignItems: 'center', gap: 3, minHeight: 44 }}
          >
            <Icon name={tab.icon} size={24} color={color} />
            <Txt variant={focused ? 'heavy' : 'bold'} size={11} color={color}>{tab.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { theme } = useTheme();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.bg } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="stock" />
      <Tabs.Screen name="lists" />
      <Tabs.Screen name="chores" />
      <Tabs.Screen name="home" />
    </Tabs>
  );
}
