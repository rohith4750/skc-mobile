import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { Home, ClipboardList, Receipt, Truck, LayoutGrid, Users } from 'lucide-react-native';
import { Colors, Shadows } from '../theme/colors';

const ICONS: Record<string, any> = {
  Home,
  Orders: ClipboardList,
  Bills: Receipt,
  Delivery: Truck,
  MoreStack: LayoutGrid,
  CustomersTab: Users,
};

const LABELS: Record<string, string> = {
  Home: 'Home',
  Orders: 'Orders',
  Bills: 'Bills',
  Delivery: 'Delivery',
  MoreStack: 'More',
  CustomersTab: 'Customers',
};

const TabItem = ({ routeName, focused, onPress, onLongPress }: any) => {
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(progress, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [focused, progress]);

  const Icon = ICONS[routeName] || Home;
  const pillScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={LABELS[routeName]}
    >
      <View style={styles.iconWrap}>
        <Animated.View style={[styles.pill, { opacity: progress, transform: [{ scaleX: pillScale }] }]} />
        <Icon size={22} color={focused ? Colors.primary : Colors.textTertiary} strokeWidth={focused ? 2.4 : 1.9} />
      </View>
      <Text style={[styles.label, focused && styles.labelActive]}>{LABELS[routeName] || routeName}</Text>
    </Pressable>
  );
};

// Full-screen flows (forms / checkout) hide the tab bar so the user can focus.
// OrderDetail has its own sticky action bar, so the tab bar would stack under it.
const HIDDEN_ON = ['NewOrder', 'CustomerForm', 'MenuItemForm', 'UserForm', 'OrderDetail'];

const TabBar = ({ state, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const nested = getFocusedRouteNameFromRoute(state.routes[state.index]);
  if (nested && HIDDEN_ON.includes(nested)) return null;

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route: any, index: number) => {
        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };
        const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });
        return <TabItem key={route.key} routeName={route.name} focused={focused} onPress={onPress} onLongPress={onLongPress} />;
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    paddingTop: 8,
    paddingHorizontal: 8,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    ...Shadows.large,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    width: 56,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: 16,
    backgroundColor: Colors.primaryLight,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textTertiary,
  },
  labelActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
});

export default TabBar;
