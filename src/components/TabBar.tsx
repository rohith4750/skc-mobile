import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { Home, ClipboardList, Receipt, Truck, LayoutGrid, Users } from 'lucide-react-native';
import { Colors, Fonts, Shadows } from '../theme/colors';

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
        <Icon size={21} color={focused ? Colors.primary : Colors.textTertiary} strokeWidth={focused ? 2.25 : 1.85} />
        <Animated.View style={[styles.activeGoldDot, { opacity: progress }]} />
      </View>
      <Text style={[styles.label, focused && styles.labelActive]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
        {LABELS[routeName] || routeName}
      </Text>
    </Pressable>
  );
};

// Full-screen flows (forms / checkout) hide the tab bar so the user can focus.
// OrderDetail has its own sticky action bar, so the tab bar would stack under it.
const HIDDEN_ON = ['NewOrder', 'CustomerForm', 'MenuItemForm', 'UserForm', 'OrderDetail', 'Assistant'];

const TabBar = ({ state, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const nested = getFocusedRouteNameFromRoute(state.routes[state.index]);
  const hidden = Boolean(nested && HIDDEN_ON.includes(nested));
  const barHeight = 62 + Math.max(insets.bottom, 10);
  const visibility = useRef(new Animated.Value(hidden ? 0 : 1)).current;

  useEffect(() => {
    Animated.timing(visibility, {
      toValue: hidden ? 0 : 1,
      duration: hidden ? 160 : 210,
      useNativeDriver: false,
    }).start();
  }, [hidden, visibility]);

  const height = visibility.interpolate({ inputRange: [0, 1], outputRange: [0, barHeight] });
  const translateY = visibility.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'auto'}
      style={[
        styles.barClip,
        {
          height,
          opacity: visibility,
          transform: [{ translateY }],
        },
      ]}
    >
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
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  barClip: {
    overflow: 'hidden',
    backgroundColor: Colors.background,
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: '#FFFDF9',
    paddingTop: 8,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderColor: Colors.border,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    width: 54,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
  },
  activeGoldDot: {
    position: 'absolute',
    bottom: -1,
    width: 16,
    height: 2,
    borderRadius: 1,
    backgroundColor: Colors.secondary,
  },
  label: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  labelActive: {
    fontFamily: Fonts.bold,
    color: Colors.primary,
  },
});

export default TabBar;
