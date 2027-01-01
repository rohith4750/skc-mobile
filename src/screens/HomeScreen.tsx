import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Image,
  Pressable,
  Animated,
  LayoutAnimation,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  Users,
  Plus,
  Wallet,
  Truck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  UtensilsCrossed,
  CalendarDays,
  MapPin,
  Receipt,
  Bell,
  ChefHat,
  ChartColumn,
  Milk,
  Search,
  ArrowUpRight,
} from 'lucide-react-native';
import { useGetAlertsQuery } from '../services/teamApi';
import { Colors, Fonts, TabularNums } from '../theme/colors';
import { useGetMobileDashboardQuery } from '../services/dashboardApi';
import { useGetOrdersQuery } from '../services/orderApi';
import { useGetCustomersQuery } from '../services/customerApi';
import { useGetMenuQuery } from '../services/menuApi';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../components/Toast';
import { hasPermission, Permissions } from '../utils/rbac';
import {
  Avatar,
  EmptyState,
  FadeInSection,
  PressableScale,
  Skeleton,
  StatusBadge,
  SyncStatusBanner,
  formatINR,
  formatINRCompact,
  formatShortDate,
} from '../components/ui';
import { GlobalSearchModal } from '../components/GlobalSearchModal';

const LOGO = require('../assets/skc-logo.png');

const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type Timeframe = 'today' | 'month' | 'custom' | 'all';
const TIMEFRAMES: { key: Timeframe; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'month', label: 'MTD' },
  { key: 'custom', label: 'Month' },
  { key: 'all', label: 'All' },
];

// Official poster-matched Royal Ivory, Crimson-Maroon & Burnished Gold palette
const F = {
  canvas: '#FAF4E8',
  card: '#FFFFFF',
  border: '#E6DAC4',
  hairline: '#F1E8D8',
  ink: '#2A1418',
  inkMuted: '#665255',
  inkSubtle: '#938083',
  obsidianTop: '#87071C',
  obsidianBot: '#4A020F',
  obsidianBorder: '#A31F35',
  gold: '#DFB24D',
  emerald: '#177854',
  emeraldBright: '#7EE8BD',
  emeraldSoft: '#E8F5EF',
  amber: '#B86E0A',
  amberBright: '#F6D37C',
  amberSoft: '#FDF2E0',
  maroon: '#7A0518',
  maroonSoft: '#F9ECEF',
  slateBg: '#F3ECE0',
  indigo: '#9A6B12',
  indigoSoft: '#FBF3E0',
};

const cardElevation = Platform.select({
  ios: {
    shadowColor: '#2A1418',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  default: {},
});

const heroElevation = Platform.select({
  ios: {
    shadowColor: '#4A020F',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
  },
  default: {},
});

const isExcludedFromRevenue = (o: any) => {
  const s = (o?.status || '').toLowerCase();
  return s === 'cancelled' || s === 'quotation';
};
const orderDate = (o: any) => {
  const v = o?.eventDate || o?.createdAt;
  if (!v) return null;
  const s = String(v).trim();
  const literal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
  const d = literal ? new Date(Number(literal[1]), Number(literal[2]) - 1, Number(literal[3])) : new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

const summarize = (orders: any[]) =>
  orders.reduce(
    (acc, o) => {
      const total = Number(o.totalAmount || 0);
      const advance = Number(o.advancePaid || 0);
      const remaining = Number(o.remainingAmount ?? Math.max(0, total - advance));
      acc.totalAmount += total;
      acc.collected += advance;
      acc.pending += remaining;
      acc.count += 1;
      return acc;
    },
    { totalAmount: 0, collected: 0, pending: 0, count: 0 }
  );

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const HomeScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 660;
  const { user } = useAuth();
  const { showToast } = useToast();

  const [timeframe, setTimeframe] = useState<Timeframe>('today');
  const [customMonth, setCustomMonth] = useState<number>(new Date().getMonth() + 1);
  const [customYear, setCustomYear] = useState<number>(new Date().getFullYear());
  const [refreshing, setRefreshing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);
  const progressAnim = useRef(new Animated.Value(0)).current;

  const canSeeMoney = hasPermission(user?.role, Permissions.VIEW_DASHBOARD_STATS);
  const canViewOrders = hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB);
  const canCreateOrder = hasPermission(user?.role, Permissions.CREATE_ORDER);
  const canViewCustomers = hasPermission(user?.role, Permissions.VIEW_CUSTOMERS);
  const canViewMenu = hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK);
  const canViewAnalytics = hasPermission(user?.role, Permissions.VIEW_ANALYTICS);
  const canViewAlerts = hasPermission(user?.role, Permissions.VIEW_ALERTS);
  const canViewCalendar = hasPermission(user?.role, Permissions.VIEW_EVENT_CALENDAR);

  const { data: dashboardData, isLoading: loadingDashboard, isError: dashboardError, refetch: refetchDashboard } =
    useGetMobileDashboardQuery(undefined, { skip: !canSeeMoney && !canViewOrders, refetchOnMountOrArgChange: true });
  const { data: allOrders = [], isLoading: loadingOrders, isError: ordersError, refetch: refetchOrders } =
    useGetOrdersQuery(undefined, { skip: !canViewOrders && !canSeeMoney, refetchOnMountOrArgChange: true });
  const { data: customersList = [], refetch: refetchCustomers } =
    useGetCustomersQuery(undefined, { skip: !canViewCustomers, refetchOnMountOrArgChange: true });
  const { data: menuList = [], refetch: refetchMenu } =
    useGetMenuQuery(undefined, { skip: !canViewMenu, refetchOnMountOrArgChange: true });
  const { data: alertsData, refetch: refetchAlerts } = useGetAlertsQuery(undefined, {
    skip: !canViewAlerts,
    pollingInterval: 5 * 60 * 1000,
  });

  const urgentAlerts = (alertsData?.summary?.critical || 0) + (alertsData?.summary?.high || 0);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const results = await Promise.all([
        canSeeMoney || canViewOrders ? refetchDashboard() : Promise.resolve(null),
        canViewOrders || canSeeMoney ? refetchOrders() : Promise.resolve(null),
        canViewCustomers ? refetchCustomers() : Promise.resolve(null),
        canViewMenu ? refetchMenu() : Promise.resolve(null),
        canViewAlerts ? refetchAlerts() : Promise.resolve(null),
      ]);
      const anyError = results.some((r: any) => r && r.isError);
      if (anyError) {
        showToast('Some dashboard data could not refresh', 'warning', { title: 'Offline / Error' });
      } else {
        showToast('Latest orders, revenue & alerts synced', 'info', {
          title: 'Dashboard updated',
          duration: 2400,
        });
      }
    } finally {
      setRefreshing(false);
    }
  }, [canSeeMoney, canViewOrders, canViewCustomers, canViewMenu, refetchDashboard, refetchOrders, refetchCustomers, refetchMenu, refetchAlerts, canViewAlerts, showToast]);

  const selectTimeframe = (next: Timeframe) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setTimeframe(next);
  };

  const stats = (dashboardData as any)?.data?.overview || (dashboardData as any)?.overview || (dashboardData as any)?.stats;
  const rawRecentOrders = (dashboardData as any)?.data?.recentOrders || (dashboardData as any)?.recentOrders;
  const recentOrders: any[] = (rawRecentOrders && rawRecentOrders.length > 0 ? rawRecentOrders : allOrders).slice(0, 6);

  const activeOrders = useMemo(() => allOrders.filter((o: any) => !isExcludedFromRevenue(o)), [allOrders]);

  const todayStats = useMemo(() => {
    const todayStr = new Date().toDateString();
    return summarize(activeOrders.filter((o: any) => orderDate(o)?.toDateString() === todayStr));
  }, [activeOrders]);

  const monthStats = useMemo(() => {
    const now = new Date();
    return summarize(
      activeOrders.filter((o: any) => {
        const d = orderDate(o);
        return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
    );
  }, [activeOrders]);

  const allTimeStats = useMemo(() => summarize(activeOrders), [activeOrders]);

  const customStats = useMemo(
    () =>
      summarize(
        activeOrders.filter((o: any) => {
          const d = orderDate(o);
          return d && d.getMonth() + 1 === customMonth && d.getFullYear() === customYear;
        })
      ),
    [activeOrders, customMonth, customYear]
  );

  const hero = useMemo(() => {
    if (timeframe === 'month') return { label: `${FULL_MONTH_NAMES[new Date().getMonth()]} revenue`, ...monthStats };
    if (timeframe === 'all') return { label: 'All-time billed', ...allTimeStats };
    if (timeframe === 'custom') return { label: `${FULL_MONTH_NAMES[customMonth - 1]} ${customYear}`, ...customStats };
    return {
      label: "Today's billing",
      totalAmount: stats?.todayTotalAmount != null ? Number(stats.todayTotalAmount) : todayStats.totalAmount,
      collected: stats?.todayRevenue != null ? Number(stats.todayRevenue) : todayStats.collected,
      pending: stats?.todayPendingAmount != null ? Number(stats.todayPendingAmount) : todayStats.pending,
      count: stats?.todayOrders != null ? Number(stats.todayOrders) : todayStats.count,
    };
  }, [timeframe, stats, todayStats, monthStats, allTimeStats, customStats, customMonth, customYear]);

  const collectedPct = hero.totalAmount > 0 ? Math.min(1, hero.collected / hero.totalAmount) : 0;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: collectedPct,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [collectedPct, progressAnim]);

  const counts = {
    customers: stats?.customers != null ? Number(stats.customers) : customersList.length,
    menuItems: stats?.menuItems != null ? Number(stats.menuItems) : menuList.length,
    active:
      stats?.activeOrders != null
        ? Number(stats.activeOrders)
        : allOrders.filter((o: any) => ['PENDING', 'IN_PROGRESS', 'IN PROGRESS', 'PREPARING'].includes((o.status || '').toUpperCase())).length,
    outstanding: stats?.outstanding != null ? Number(stats.outstanding) : allTimeStats.pending,
  };

  const upcoming = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return activeOrders
      .filter((o: any) => {
        const d = o.eventDate ? orderDate({ eventDate: o.eventDate }) : null;
        return d && d >= start;
      })
      .sort((a: any, b: any) => {
        const ta = orderDate({ eventDate: a.eventDate })?.getTime() || 0;
        const tb = orderDate({ eventDate: b.eventDate })?.getTime() || 0;
        return ta - tb;
      })
      .slice(0, 8);
  }, [activeOrders]);

  const stepMonth = (delta: number) => {
    let m = customMonth + delta;
    let y = customYear;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setCustomMonth(m);
    setCustomYear(y);
  };

  const openOrder = (order: any) => {
    if (canViewOrders) navigation.navigate('Orders', { screen: 'OrderDetail', params: { order } });
  };

  const quickActions = [
    canCreateOrder && { key: 'new', label: 'New order', icon: Plus, primary: true, onPress: () => navigation.navigate('Orders', { screen: 'NewOrder' }) },
    hasPermission(user?.role, Permissions.VIEW_EVENT_CALENDAR) && { key: 'cal', label: 'Calendar', icon: CalendarDays, onPress: () => navigation.navigate('MoreStack', { screen: 'EventCalendar' }) },
    hasPermission(user?.role, Permissions.VIEW_KITCHEN_PREP) && { key: 'prep', label: 'Kitchen', icon: ChefHat, onPress: () => navigation.navigate('MoreStack', { screen: 'KitchenPrep' }) },
    hasPermission(user?.role, Permissions.VIEW_ANALYTICS) && { key: 'stats', label: 'Analytics', icon: ChartColumn, onPress: () => navigation.navigate('MoreStack', { screen: 'Analytics' }) },
    hasPermission(user?.role, Permissions.LOG_HALL_EXPENSE) && { key: 'hall', label: 'Hall exp.', icon: Milk, onPress: () => navigation.navigate('MoreStack', { screen: 'HallExpenses' }) },
    hasPermission(user?.role, Permissions.MANAGE_CUSTOMERS) && { key: 'cust', label: 'Clients', icon: Users, onPress: () => navigation.navigate('MoreStack', { screen: 'Customers' }) },
    hasPermission(user?.role, Permissions.MANAGE_EXPENSES) && { key: 'exp', label: 'Expenses', icon: Wallet, onPress: () => navigation.navigate('MoreStack', { screen: 'Expenses' }) },
    hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK) && { key: 'menu', label: 'Menu', icon: UtensilsCrossed, onPress: () => navigation.navigate('MoreStack', { screen: 'Stock' }) },
    hasPermission(user?.role, Permissions.VIEW_BILLS_TAB) && { key: 'bills', label: 'Bills', icon: Receipt, onPress: () => navigation.navigate('Bills') },
    hasPermission(user?.role, Permissions.VIEW_DELIVERY_TAB) && { key: 'del', label: 'Dispatch', icon: Truck, onPress: () => navigation.navigate('Delivery') },
  ].filter(Boolean).slice(0, 4) as any[];

  const metrics = [
    canViewOrders && {
      key: 'active',
      icon: ClipboardList,
      iconColor: F.maroon,
      iconBg: F.maroonSoft,
      label: 'Active orders',
      value: String(counts.active),
      hint: 'In pipeline',
      onPress: () => navigation.navigate('Orders', { screen: 'OrdersHome' }),
    },
    canViewCustomers && {
      key: 'customers',
      icon: Users,
      iconColor: F.indigo,
      iconBg: F.indigoSoft,
      label: 'Customers',
      value: String(counts.customers),
      hint: 'Saved clients',
      onPress: hasPermission(user?.role, Permissions.MANAGE_CUSTOMERS) ? () => navigation.navigate('MoreStack', { screen: 'Customers' }) : undefined,
    },
    canViewMenu && {
      key: 'menu',
      icon: UtensilsCrossed,
      iconColor: F.emerald,
      iconBg: F.emeraldSoft,
      label: 'Menu items',
      value: String(counts.menuItems),
      hint: 'Live catalogue',
      onPress: () => navigation.navigate('MoreStack', { screen: 'Stock' }),
    },
    canSeeMoney && {
      key: 'outstanding',
      icon: Wallet,
      iconColor: F.amber,
      iconBg: F.amberSoft,
      label: 'Outstanding',
      value: formatINRCompact(counts.outstanding),
      hint: 'Receivables due',
      onPress: hasPermission(user?.role, Permissions.VIEW_BILLS_TAB) ? () => navigation.navigate('Bills') : undefined,
    },
  ].filter(Boolean) as any[];

  const loading = loadingDashboard && loadingOrders;
  const displayName = user?.username || 'Admin';
  const hasSyncError = dashboardError || ordersError;
  const gutter = isWide ? 24 : 16;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* ---------- Clean Warm-White Top Bar ---------- */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8, paddingHorizontal: gutter }]}>
        <View style={styles.topRowInner}>
          <Image source={LOGO} style={styles.crest} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.brandSub} numberOfLines={1}>SRIVATSASA &amp; KOUNDINYA CATERERS</Text>
            <Text style={styles.greeting} numberOfLines={1}>
              {greeting()}, <Text style={styles.userName}>{displayName}</Text>
            </Text>
          </View>
          <PressableScale onPress={() => setSearchOpen(true)} style={styles.topIconBtn} accessibilityLabel="Quick search">
            <Search size={18} color={F.ink} strokeWidth={2} />
          </PressableScale>
          {canViewAlerts && (
            <PressableScale
              onPress={() => navigation.navigate('MoreStack', { screen: 'Alerts' })}
              style={styles.topIconBtn}
              accessibilityLabel={urgentAlerts > 0 ? `Alerts, ${urgentAlerts} urgent` : 'Alerts'}
            >
              <Bell size={18} color={F.ink} strokeWidth={2} />
              {urgentAlerts > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{urgentAlerts > 9 ? '9+' : urgentAlerts}</Text>
                </View>
              )}
            </PressableScale>
          )}
        </View>
      </View>

      {hasSyncError && (
        <SyncStatusBanner
          message="Showing cached data — server unreachable"
          onRetry={onRefresh}
        />
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: gutter }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={F.ink} colors={[F.maroon]} />}
      >
        <View style={styles.contentMax}>
          {/* ---------- Signature Royal Maroon Hero Card ---------- */}
          {canSeeMoney && (
            <FadeInSection delay={0} offset={6}>
              <LinearGradient
                colors={[F.obsidianTop, F.obsidianBot]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.heroCard, isWide && styles.heroCardWide]}
              >
                <View style={styles.heroGoldSheen} />

                <View style={[styles.heroMainRow, isWide && { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 24 }]}>
                  <View style={isWide ? { flex: 1 } : undefined}>
                    <View style={styles.heroLabelRow}>
                      <Text style={styles.heroOverline}>{hero.label.toUpperCase()}</Text>
                      <View style={styles.pctPill}>
                        <View style={styles.pctDot} />
                        <Text style={styles.pctText}>{Math.round(collectedPct * 100)}% collected</Text>
                      </View>
                    </View>
                    <View style={styles.heroValueSlot}>
                      {loading ? (
                        <Skeleton width={180} height={36} radius={8} style={{ backgroundColor: 'rgba(255,255,255,0.12)' }} />
                      ) : (
                        <Text style={[styles.heroValue, isWide && { fontSize: 40 }]} numberOfLines={1} adjustsFontSizeToFit>
                          {formatINR(hero.totalAmount)}
                        </Text>
                      )}
                    </View>
                  </View>

                  <View style={[styles.segmentTrack, isWide && { width: 320, marginTop: 0 }]}>
                    {TIMEFRAMES.map((t) => {
                      const active = timeframe === t.key;
                      return (
                        <Pressable
                          key={t.key}
                          onPress={() => selectTimeframe(t.key)}
                          style={[styles.segment, active && styles.segmentActive]}
                        >
                          <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{t.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {timeframe === 'custom' && (
                  <View style={styles.monthStepper}>
                    <Pressable onPress={() => stepMonth(-1)} hitSlop={10} style={styles.stepBtn}>
                      <ChevronLeft size={15} color={Colors.white} />
                    </Pressable>
                    <Text style={styles.monthStepperText}>{FULL_MONTH_NAMES[customMonth - 1]} {customYear}</Text>
                    <Pressable onPress={() => stepMonth(1)} hitSlop={10} style={styles.stepBtn}>
                      <ChevronRight size={15} color={Colors.white} />
                    </Pressable>
                  </View>
                )}

                <View style={styles.progressTrack} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
                  <Animated.View
                    style={[
                      styles.progressFill,
                      {
                        width: '100%',
                        transform: [{ translateX: progressAnim.interpolate({ inputRange: [0, 1], outputRange: [-(trackWidth || 320), 0] }) }],
                      },
                    ]}
                  />
                </View>

                <View style={styles.heroStats}>
                  <View style={styles.heroStatCell}>
                    <Text style={styles.heroStatLbl}>ORDERS</Text>
                    <Text style={styles.heroStatVal}>{hero.count}</Text>
                  </View>
                  <View style={styles.heroStatDiv} />
                  <View style={styles.heroStatCell}>
                    <Text style={styles.heroStatLbl}>COLLECTED</Text>
                    <Text style={[styles.heroStatVal, { color: F.emeraldBright }]}>{formatINRCompact(hero.collected)}</Text>
                  </View>
                  <View style={styles.heroStatDiv} />
                  <View style={styles.heroStatCell}>
                    <Text style={styles.heroStatLbl}>PENDING</Text>
                    <Text style={[styles.heroStatVal, { color: hero.pending > 0 ? F.amberBright : Colors.white }]}>{formatINRCompact(hero.pending)}</Text>
                  </View>
                </View>
              </LinearGradient>
            </FadeInSection>
          )}

          {/* ---------- Crisp Quick Actions ---------- */}
          {quickActions.length > 0 && (
            <FadeInSection delay={40} offset={6}>
              <View style={styles.quickRow}>
                {quickActions.map((a) => (
                  <PressableScale
                    key={a.key}
                    onPress={a.onPress}
                    style={[
                      styles.quickBtn,
                      isWide && styles.quickBtnWide,
                      a.primary && styles.quickBtnPrimary,
                    ]}
                    scaleTo={0.97}
                  >
                    <a.icon size={18} color={a.primary ? Colors.white : F.ink} strokeWidth={2} />
                    <Text
                      style={[
                        styles.quickLabel,
                        isWide && { fontSize: 13.5 },
                        a.primary && { color: Colors.white },
                      ]}
                      numberOfLines={1}
                    >
                      {a.label}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            </FadeInSection>
          )}

          {/* ---------- Overview Grid ---------- */}
          {metrics.length > 0 && (
          <FadeInSection delay={80} offset={6}>
            <View style={styles.secHeader}>
              <Text style={styles.secTitle}>Overview</Text>
              {canViewAnalytics && (
                <Pressable onPress={() => navigation.navigate('MoreStack', { screen: 'Analytics' })} hitSlop={8} style={styles.secLink}>
                  <Text style={styles.secLinkText}>Analytics</Text>
                  <ArrowUpRight size={14} color={F.maroon} strokeWidth={2.2} />
                </Pressable>
              )}
            </View>

            {isWide ? (
              <View style={styles.metricRow4}>
                {metrics.map(({ key, ...rest }) => (
                  <MetricCard key={key} {...rest} compact />
                ))}
              </View>
            ) : (
              <View style={styles.metricGrid2}>
                <View style={styles.metricPair}>
                  {metrics[0] && (() => { const { key, ...rest } = metrics[0]; return <MetricCard key={key} {...rest} />; })()}
                  {metrics[1] && (() => { const { key, ...rest } = metrics[1]; return <MetricCard key={key} {...rest} />; })()}
                </View>
                {(metrics[2] || metrics[3]) && (
                  <View style={styles.metricPair}>
                    {metrics[2] && (() => { const { key, ...rest } = metrics[2]; return <MetricCard key={key} {...rest} />; })()}
                    {metrics[3] ? (() => { const { key, ...rest } = metrics[3]; return <MetricCard key={key} {...rest} />; })() : <View style={{ flex: 1 }} />}
                  </View>
                )}
              </View>
            )}
          </FadeInSection>
          )}

          {/* ---------- Upcoming Events Carousel ---------- */}
          {canViewOrders && (
            <FadeInSection delay={120} offset={6}>
              <View style={styles.secHeader}>
                <Text style={styles.secTitle}>Upcoming events</Text>
                {upcoming.length > 0 && (
                  <Pressable
                    onPress={() =>
                      canViewCalendar
                        ? navigation.navigate('MoreStack', { screen: 'EventCalendar' })
                        : navigation.navigate('Orders', { screen: 'OrdersHome' })
                    }
                    hitSlop={8}
                    style={styles.secLink}
                  >
                    <Text style={styles.secLinkText}>See calendar</Text>
                    <ChevronRight size={14} color={F.maroon} strokeWidth={2.2} />
                  </Pressable>
                )}
              </View>
              {upcoming.length === 0 ? (
                <View style={styles.emptyCard}>
                  <EmptyState icon={CalendarDays} title="No upcoming events" message="Confirmed bookings with future dates appear here." />
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 12, paddingLeft: gutter, paddingRight: gutter }}
                  style={{ marginHorizontal: -gutter }}
                >
                  {upcoming.map((o: any) => (
                    <EventCard key={o.id} order={o} onPress={() => openOrder(o)} />
                  ))}
                </ScrollView>
              )}
            </FadeInSection>
          )}

          {/* ---------- Recent Orders Ledger ---------- */}
          {canViewOrders && (
            <FadeInSection delay={160} offset={6}>
              <View style={styles.secHeader}>
                <Text style={styles.secTitle}>Recent orders</Text>
                {recentOrders.length > 0 && (
                  <Pressable onPress={() => navigation.navigate('Orders', { screen: 'OrdersHome' })} hitSlop={8} style={styles.secLink}>
                    <Text style={styles.secLinkText}>View all</Text>
                    <ChevronRight size={14} color={F.maroon} strokeWidth={2.2} />
                  </Pressable>
                )}
              </View>
              <View style={styles.ledgerCard}>
                {loading ? (
                  [0, 1, 2].map((i) => (
                    <View key={i} style={[styles.ledgerRow, i < 2 && styles.ledgerDiv, { gap: 12 }]}>
                      <Skeleton width={38} height={38} radius={10} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <Skeleton width="52%" height={13} />
                        <Skeleton width="32%" height={11} />
                      </View>
                    </View>
                  ))
                ) : recentOrders.length === 0 ? (
                  <EmptyState
                    icon={ClipboardList}
                    title="No orders yet"
                    message="Create your first booking to get started."
                    actionLabel={canCreateOrder ? 'Create order' : undefined}
                    onAction={() => navigation.navigate('Orders', { screen: 'NewOrder' })}
                  />
                ) : (
                  recentOrders.map((o: any, idx: number) => (
                    <Pressable
                      key={o.id || idx}
                      onPress={() => openOrder(o)}
                      style={({ pressed }) => [
                        styles.ledgerRow,
                        idx < recentOrders.length - 1 && styles.ledgerDiv,
                        pressed && { backgroundColor: '#FCF6EB' },
                      ]}
                    >
                      <Avatar name={o.customer?.name} size={38} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.ledgerName} numberOfLines={1}>{o.customer?.name || 'Walk-in customer'}</Text>
                        <Text style={styles.ledgerMeta} numberOfLines={1}>
                          #{String(o.id || '').slice(-6).toUpperCase()} · {formatShortDate(o.eventDate || o.createdAt)}
                          {o.eventName ? ` · ${o.eventName}` : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        {canSeeMoney && <Text style={styles.ledgerAmount}>{formatINR(o.totalAmount)}</Text>}
                        <StatusBadge status={o.status} size="sm" />
                      </View>
                    </Pressable>
                  ))
                )}
              </View>
            </FadeInSection>
          )}
        </View>
      </ScrollView>

      <GlobalSearchModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        navigation={navigation}
        userRole={user?.role}
        orders={allOrders}
        customers={customersList}
        menuItems={menuList}
      />
    </View>
  );
};

/* ---------------- Sub-components ---------------- */

const MetricCard = ({ icon: Icon, iconColor, iconBg, label, value, hint, onPress, compact }: any) => (
  <PressableScale onPress={onPress} style={[styles.metricCard, compact && { padding: 14 }]} scaleTo={0.98}>
    <View style={styles.metricHead}>
      <View style={[styles.metricIcon, { backgroundColor: iconBg }]}>
        <Icon size={16} color={iconColor} strokeWidth={2} />
      </View>
      <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
    <View style={styles.metricFoot}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.metricLabel} numberOfLines={1}>{label}</Text>
        <Text style={styles.metricHint} numberOfLines={1}>{hint}</Text>
      </View>
      {onPress && <ArrowUpRight size={14} color={F.inkSubtle} strokeWidth={2} />}
    </View>
  </PressableScale>
);

const EventCard = ({ order, onPress }: any) => {
  const d = orderDate({ eventDate: order.eventDate }) || new Date(order.eventDate);
  const today = new Date();
  const diffDays = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(today).setHours(0, 0, 0, 0)) / 86400000);
  const when = diffDays === 0 ? 'TODAY' : diffDays === 1 ? 'TOMORROW' : `IN ${diffDays}D`;
  const urgent = diffDays <= 1;
  const title = order.customer?.name || order.eventName || 'Catering event';
  const subParts = [
    order.eventName && order.customer?.name ? order.eventName : null,
    order.items?.length ? `${order.items.length} dishes` : null,
    order.numberOfMembers ? `${order.numberOfMembers} guests` : null,
  ].filter(Boolean);

  return (
    <PressableScale onPress={onPress} style={styles.eventCard} scaleTo={0.98}>
      <View style={styles.eventTop}>
        <View style={styles.dateBadge}>
          <View style={styles.dateMonthBar}>
            <Text style={styles.dateMonth}>{d.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</Text>
          </View>
          <Text style={styles.dateDay}>{d.getDate()}</Text>
        </View>
        <View style={[styles.whenBadge, urgent && { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
          <Text style={[styles.whenText, urgent && { color: '#DC2626' }]}>{when}</Text>
        </View>
      </View>
      <Text style={styles.eventName} numberOfLines={1}>{title}</Text>
      <Text style={styles.eventClient} numberOfLines={1}>{subParts.join(' · ') || 'Scheduled booking'}</Text>
      {!!(order.venue || order.address) && (
        <View style={styles.eventVenueRow}>
          <MapPin size={11} color={F.inkSubtle} strokeWidth={2} />
          <Text style={styles.eventVenue} numberOfLines={1}>{order.venue || order.address}</Text>
        </View>
      )}
    </PressableScale>
  );
};

/* ---------------- Styles ---------------- */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: F.canvas },

  topBar: {
    backgroundColor: '#FFFDF9',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: F.border,
  },
  topRowInner: {
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  crest: { width: 38, height: 38, resizeMode: 'contain' },
  brandSub: {
    fontFamily: Fonts.bold,
    fontSize: 9.5,
    letterSpacing: 1.1,
    color: F.maroon,
  },
  greeting: {
    fontFamily: Fonts.regular,
    fontSize: 15.5,
    color: F.inkMuted,
    marginTop: 1,
  },
  userName: {
    fontFamily: Fonts.bold,
    color: F.ink,
    textTransform: 'capitalize',
  },
  topIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: F.slateBg,
    borderWidth: 1,
    borderColor: F.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    borderRadius: 9,
    backgroundColor: F.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: F.card,
  },
  bellBadgeText: { fontFamily: Fonts.bold, fontSize: 9, color: Colors.white, ...TabularNums },

  scrollContent: { paddingTop: 18, paddingBottom: 32 },
  contentMax: { maxWidth: 960, width: '100%', alignSelf: 'center' },

  heroCard: {
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: F.obsidianBorder,
    overflow: 'hidden',
    ...heroElevation,
  },
  heroCardWide: { padding: 24 },
  heroGoldSheen: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 2,
    backgroundColor: 'rgba(223,178,77,0.85)',
  },
  heroMainRow: { gap: 14 },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  heroOverline: {
    flexShrink: 1,
    fontFamily: Fonts.semiBold,
    fontSize: 10.5,
    letterSpacing: 1.0,
    color: 'rgba(255,255,255,0.62)',
  },
  pctPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  pctDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: F.gold },
  pctText: { fontFamily: Fonts.semiBold, fontSize: 10.5, color: 'rgba(255,255,255,0.88)', ...TabularNums },

  heroValueSlot: { minHeight: 44, justifyContent: 'center', marginTop: 6 },
  heroValue: {
    fontFamily: Fonts.bold,
    fontSize: 34,
    letterSpacing: -1.0,
    color: Colors.white,
    ...TabularNums,
  },

  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    padding: 3,
  },
  segment: { flex: 1, paddingVertical: 7, borderRadius: 7, alignItems: 'center' },
  segmentActive: { backgroundColor: Colors.white },
  segmentText: { fontFamily: Fonts.medium, fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  segmentTextActive: { fontFamily: Fonts.bold, color: F.ink },

  monthStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 10,
    marginTop: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 4,
  },
  stepBtn: { width: 26, height: 26, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  monthStepperText: { fontFamily: Fonts.semiBold, fontSize: 12.5, color: Colors.white, minWidth: 112, textAlign: 'center', ...TabularNums },

  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginTop: 18,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 2, backgroundColor: F.gold },

  heroStats: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  heroStatCell: { flex: 1, alignItems: 'flex-start' },
  heroStatLbl: { fontFamily: Fonts.medium, fontSize: 10, letterSpacing: 0.8, color: 'rgba(255,255,255,0.52)' },
  heroStatVal: { fontFamily: Fonts.bold, fontSize: 17, color: Colors.white, marginTop: 2, ...TabularNums },
  heroStatDiv: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.14)', marginHorizontal: 14 },

  quickRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  quickBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: F.card,
    borderWidth: 1,
    borderColor: F.border,
    ...cardElevation,
  },
  quickBtnWide: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
  },
  quickBtnPrimary: {
    backgroundColor: F.maroon,
    borderColor: F.maroon,
  },
  quickLabel: { fontFamily: Fonts.semiBold, fontSize: 11.5, color: F.ink, textAlign: 'center' },

  secHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  secTitle: { fontFamily: Fonts.bold, fontSize: 16.5, letterSpacing: -0.3, color: F.ink },
  secLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  secLinkText: { fontFamily: Fonts.semiBold, fontSize: 12.5, color: F.maroon },

  metricRow4: { flexDirection: 'row', gap: 12 },
  metricGrid2: { gap: 10 },
  metricPair: { flexDirection: 'row', gap: 10 },
  metricCard: {
    flex: 1,
    backgroundColor: F.card,
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: F.border,
    gap: 12,
    ...cardElevation,
  },
  metricHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metricIcon: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  metricValue: { fontFamily: Fonts.bold, fontSize: 22, letterSpacing: -0.6, color: F.ink, ...TabularNums },
  metricFoot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 },
  metricLabel: { fontFamily: Fonts.semiBold, fontSize: 13, color: F.ink },
  metricHint: { fontFamily: Fonts.regular, fontSize: 11, color: F.inkSubtle, marginTop: 1 },

  emptyCard: {
    backgroundColor: F.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: F.border,
    padding: 12,
  },
  eventCard: {
    width: 230,
    backgroundColor: F.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: F.border,
    ...cardElevation,
  },
  eventTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  dateBadge: {
    width: 44,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: F.border,
    alignItems: 'center',
    backgroundColor: F.card,
  },
  dateMonthBar: { width: '100%', backgroundColor: F.maroon, paddingVertical: 2, alignItems: 'center' },
  dateMonth: { fontFamily: Fonts.bold, fontSize: 9, letterSpacing: 0.6, color: Colors.white },
  dateDay: { fontFamily: Fonts.bold, fontSize: 17, color: F.ink, paddingVertical: 2.5, ...TabularNums },
  whenBadge: { backgroundColor: F.slateBg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3.5, borderWidth: 1, borderColor: F.border },
  whenText: { fontFamily: Fonts.bold, fontSize: 9.5, letterSpacing: 0.5, color: F.inkMuted, ...TabularNums },
  eventName: { fontFamily: Fonts.semiBold, fontSize: 14.5, color: F.ink, letterSpacing: -0.2 },
  eventClient: { fontFamily: Fonts.regular, fontSize: 12, color: F.inkMuted, marginTop: 2 },
  eventVenueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  eventVenue: { fontFamily: Fonts.medium, fontSize: 11, color: F.inkSubtle, flex: 1 },

  ledgerCard: {
    backgroundColor: F.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: F.border,
    overflow: 'hidden',
    ...cardElevation,
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  ledgerDiv: { borderBottomWidth: 1, borderBottomColor: F.hairline },
  ledgerName: { fontFamily: Fonts.semiBold, fontSize: 14, color: F.ink, letterSpacing: -0.15 },
  ledgerMeta: { fontFamily: Fonts.regular, fontSize: 11.5, color: F.inkMuted, marginTop: 2, ...TabularNums },
  ledgerAmount: { fontFamily: Fonts.bold, fontSize: 14, color: F.ink, ...TabularNums },
});

export default HomeScreen;
