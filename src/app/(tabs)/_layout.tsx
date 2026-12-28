import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { Icon, type ICONS } from '../../ui/art';
import { Txt } from '../../ui/kit';
import { useBigText } from '../../ui/useBigText';

const TABS: Record<string, { label: string; icon: keyof typeof ICONS }> = {
  index: { label: 'Today', icon: 'today' },
  stock: { label: 'Stock', icon: 'stock' },
  lists: { label: 'Lists', icon: 'lists' },
  chores: { label: 'Chores', icon: 'chores' },
  bills: { label: 'Bills', icon: 'receipt' },
};

/** A bar that floats above the phone's own home bar, so the two never read as one block. */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { big, probe } = useBigText();
  // Below this (a page zoomed right in) the names can't fit, so only the open tab says its own.
  const words = width >= 250;
  const c = theme.colors;
  const { hardShadow: hard, softShadow, borderWidth } = theme.shape;
  const radius = 26;
  const soft = softShadow ?? { color: c.ink, opacity: 0.1, radius: 12, y: 3 };
  return (
    <View
      style={{
        backgroundColor: c.bg,
        paddingTop: 6,
        paddingHorizontal: width < 340 ? 6 : 12,
        paddingBottom: insets.bottom + 10 + (hard?.y ?? 0),
      }}
    >
      {probe}
      <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        {hard ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute', top: hard.y, left: hard.x, right: -hard.x, bottom: -hard.y,
              backgroundColor: hard.color, borderRadius: radius,
            }}
          />
        ) : null}
        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: 'row',
            gap: 2,
            padding: 5,
            backgroundColor: c.surface,
            borderRadius: radius,
            borderWidth: Math.max(borderWidth, 1),
            borderColor: c.line,
            ...(hard
              ? null
              : {
                  shadowColor: soft.color, shadowOpacity: soft.opacity, shadowRadius: soft.radius,
                  shadowOffset: { width: 0, height: soft.y }, elevation: 4,
                }),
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
                aria-selected={focused}
                accessibilityLabel={tab.label}
                onPress={() => {
                  if (!focused) navigateToTab(route.key);
                }}
                style={{
                  flex: words || !focused ? 1 : 2, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 50,
                  borderRadius: radius - 6, backgroundColor: focused ? c.soft : 'transparent',
                }}
              >
                <Icon name={tab.icon} size={22} color={color} />
                {words || focused ? <Txt variant={focused ? 'heavy' : 'bold'} size={big ? 12 : 13} style={big ? { letterSpacing: -0.3 } : null} numberOfLines={1} color={focused ? c.ink : c.muted}>{tab.label}</Txt> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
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
      <Tabs.Screen name="bills" />
    </Tabs>
  );
}
