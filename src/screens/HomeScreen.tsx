import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Image, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Users,
  Plus,
  Wallet,
  Truck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  UtensilsCrossed,
  IndianRupee,
  CalendarDays,
  MapPin,
  Flame,
  Receipt,
  Bell,
  ChefHat,
  ChartColumn,
  Milk,
} from 'lucide-react-native';
import { useGetAlertsQuery } from '../services/teamApi';
import { Colors, Gradients, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import { useGetMobileDashboardQuery } from '../services/dashboardApi';
import { useGetOrdersQuery } from '../services/orderApi';
import { useGetCustomersQuery } from '../services/customerApi';
import { useGetMenuQuery } from '../services/menuApi';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import {
  Avatar,
  Card,
  EmptyState,
  PressableScale,
  SectionHeader,
  Skeleton,
  StatusBadge,
  formatINR,
  formatINRCompact,
  formatShortDate,
} from '../components/ui';

const LOGO = require('../assets/icon.png');

const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type Timeframe = 'today' | 'month' | 'all' | 'custom';
const TIMEFRAMES: { key: Timeframe; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Pick month' },
  { key: 'all', label: 'All time' },
];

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

/** Sum totals / advance / remaining for a list of orders. */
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
  const { user } = useAuth();
  const [timeframe, setTimeframe] = useState<Timeframe>('today');
  const [customMonth, setCustomMonth] = useState<number>(new Date().getMonth() + 1);
  const [customYear, setCustomYear] = useState<number>(new Date().getFullYear());

  const canSeeMoney = hasPermission(user?.role, Permissions.VIEW_DASHBOARD_STATS);
  const canViewOrders = hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB);
  const canCreateOrder = hasPermission(user?.role, Permissions.CREATE_ORDER);
  const canViewCustomers = hasPermission(user?.role, Permissions.VIEW_CUSTOMERS);
  const canViewMenu = hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK);

  const { data: dashboardData, isLoading: loadingDashboard, isFetching, refetch: refetchDashboard } =
    useGetMobileDashboardQuery(undefined, { skip: !canSeeMoney && !canViewOrders, refetchOnMountOrArgChange: true });
  const { data: allOrders = [], isLoading: loadingOrders, refetch: refetchOrders } =
    useGetOrdersQuery(undefined, { skip: !canViewOrders && !canSeeMoney, refetchOnMountOrArgChange: true });
  const { data: customersList = [], refetch: refetchCustomers } =
    useGetCustomersQuery(undefined, { skip: !canViewCustomers, refetchOnMountOrArgChange: true });
  const { data: menuList = [], refetch: refetchMenu } =
    useGetMenuQuery(undefined, { skip: !canViewMenu, refetchOnMountOrArgChange: true });

  const canViewAlerts = hasPermission(user?.role, Permissions.VIEW_ALERTS);
  const canViewCalendar = hasPermission(user?.role, Permissions.VIEW_EVENT_CALENDAR);
  const { data: alertsData, refetch: refetchAlerts } = useGetAlertsQuery(undefined, {
    skip: !canViewAlerts,
    pollingInterval: 5 * 60 * 1000,
  });
  // Badge shows only urgent alerts (critical + high) so it stays meaningful
  const urgentAlerts = (alertsData?.summary?.critical || 0) + (alertsData?.summary?.high || 0);

  const onRefresh = () => {
    if (canSeeMoney || canViewOrders) refetchDashboard();
    if (canViewOrders || canSeeMoney) refetchOrders();
    if (canViewCustomers) refetchCustomers();
    if (canViewMenu) refetchMenu();
    if (canViewAlerts) refetchAlerts();
  };

  const stats = (dashboardData as any)?.data?.overview || (dashboardData as any)?.overview || (dashboardData as any)?.stats;
  const rawRecentOrders = (dashboardData as any)?.data?.recentOrders || (dashboardData as any)?.recentOrders;
  const recentOrders: any[] = (rawRecentOrders && rawRecentOrders.length > 0 ? rawRecentOrders : allOrders).slice(0, 5);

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
    if (timeframe === 'all') return { label: 'All-time revenue', ...allTimeStats };
    if (timeframe === 'custom') return { label: `${FULL_MONTH_NAMES[customMonth - 1]} ${customYear} revenue`, ...customStats };
    // Today: prefer server-computed figures when provided (including legitimate 0 values)
    return {
      label: "Today's revenue",
      totalAmount: stats?.todayTotalAmount != null ? Number(stats.todayTotalAmount) : todayStats.totalAmount,
      collected: stats?.todayRevenue != null ? Number(stats.todayRevenue) : todayStats.collected,
      pending: stats?.todayPendingAmount != null ? Number(stats.todayPendingAmount) : todayStats.pending,
      count: stats?.todayOrders != null ? Number(stats.todayOrders) : todayStats.count,
    };
  }, [timeframe, stats, todayStats, monthStats, allTimeStats, customStats, customMonth, customYear]);

  const collectedPct = hero.totalAmount > 0 ? Math.min(1, hero.collected / hero.totalAmount) : 0;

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
        const d = o.eventDate ? new Date(o.eventDate) : null;
        return d && !isNaN(d.getTime()) && d >= start;
      })
      .sort((a: any, b: any) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime())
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
    hasPermission(user?.role, Permissions.LOG_HALL_EXPENSE) && { key: 'hall', label: 'Hall expense', icon: Milk, tint: Colors.info, bg: Colors.infoLight, onPress: () => navigation.navigate('MoreStack', { screen: 'HallExpenses' }) },
    hasPermission(user?.role, Permissions.VIEW_KITCHEN_PREP) && { key: 'prep', label: 'Kitchen', icon: ChefHat, tint: Colors.warning, bg: Colors.warningLight, onPress: () => navigation.navigate('MoreStack', { screen: 'KitchenPrep' }) },
    canViewCalendar && { key: 'cal', label: 'Calendar', icon: CalendarDays, tint: Colors.info, bg: Colors.infoLight, onPress: () => navigation.navigate('MoreStack', { screen: 'EventCalendar' }) },
    hasPermission(user?.role, Permissions.VIEW_ANALYTICS) && { key: 'stats', label: 'Analytics', icon: ChartColumn, tint: Colors.success, bg: Colors.successLight, onPress: () => navigation.navigate('MoreStack', { screen: 'Analytics' }) },
    hasPermission(user?.role, Permissions.MANAGE_CUSTOMERS) && { key: 'cust', label: 'Customers', icon: Users, tint: Colors.info, bg: Colors.infoLight, onPress: () => navigation.navigate('MoreStack', { screen: 'Customers' }) },
    hasPermission(user?.role, Permissions.MANAGE_EXPENSES) && { key: 'exp', label: 'Expenses', icon: Wallet, tint: Colors.warning, bg: Colors.warningLight, onPress: () => navigation.navigate('MoreStack', { screen: 'Expenses' }) },
    hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK) && { key: 'menu', label: 'Menu', icon: UtensilsCrossed, tint: Colors.success, bg: Colors.successLight, onPress: () => navigation.navigate('MoreStack', { screen: 'Stock' }) },
    hasPermission(user?.role, Permissions.VIEW_BILLS_TAB) && { key: 'bills', label: 'Bills', icon: Receipt, tint: Colors.purple, bg: Colors.purpleLight, onPress: () => navigation.navigate('Bills') },
    hasPermission(user?.role, Permissions.VIEW_DELIVERY_TAB) && { key: 'del', label: 'Delivery', icon: Truck, tint: Colors.primary, bg: Colors.primaryLight, onPress: () => navigation.navigate('Delivery') },
  ].filter(Boolean).slice(0, 4) as any[];

  const loading = loadingDashboard && loadingOrders;
  const displayName = user?.username || 'there';

  return (
    <View style={styles.container}>
      {/* ---------- Fixed header: greeting stays put while content scrolls ---------- */}
      <LinearGradient colors={Gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.fixedHeader, { paddingTop: insets.top + 10 }]}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>{greeting()} 👋</Text>
            <Text style={styles.userName} numberOfLines={1}>{displayName}</Text>
          </View>
          {canViewAlerts && (
            <PressableScale
              onPress={() => navigation.navigate('MoreStack', { screen: 'Alerts' })}
              style={styles.bellBtn}
              accessibilityLabel={urgentAlerts > 0 ? `Alerts, ${urgentAlerts} urgent` : 'Alerts'}
            >
              <Bell size={20} color={Colors.white} strokeWidth={2.2} />
              {urgentAlerts > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{urgentAlerts > 9 ? '9+' : urgentAlerts}</Text>
                </View>
              )}
            </PressableScale>
          )}
          <PressableScale onPress={() => navigation.navigate('MoreStack', { screen: 'MoreGrid' })} style={styles.logoBadge} accessibilityLabel="Open profile and more">
            <Image source={LOGO} style={styles.headerLogo} />
          </PressableScale>
        </View>
      </LinearGradient>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={isFetching} onRefresh={onRefresh} tintColor={Colors.white} colors={[Colors.primary]} />}
      >
        {/* ---------- Hero ---------- */}
        <LinearGradient colors={Gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: 4 }, !canSeeMoney && { paddingBottom: 20 }]}>
          <View style={styles.heroDecorA} />
          <View style={styles.heroDecorB} />


          {canSeeMoney && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.segmentRow}>
                {TIMEFRAMES.map((t) => {
                  const active = timeframe === t.key;
                  return (
                    <Pressable key={t.key} onPress={() => setTimeframe(t.key)} style={[styles.segment, active && styles.segmentActive]}>
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{t.label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {timeframe === 'custom' && (
                <View style={styles.monthStepper}>
                  <Pressable onPress={() => stepMonth(-1)} hitSlop={10} style={styles.stepBtn}>
                    <ChevronLeft size={18} color={Colors.white} />
                  </Pressable>
                  <Text style={styles.monthStepperText}>{FULL_MONTH_NAMES[customMonth - 1]} {customYear}</Text>
                  <Pressable onPress={() => stepMonth(1)} hitSlop={10} style={styles.stepBtn}>
                    <ChevronRight size={18} color={Colors.white} />
                  </Pressable>
                </View>
              )}

              <Text style={styles.heroLabel}>{hero.label}</Text>
              {loading ? (
                <Skeleton width={180} height={38} style={{ marginTop: 6, backgroundColor: 'rgba(255,255,255,0.2)' }} />
              ) : (
                <Text style={styles.heroValue}>{formatINR(hero.totalAmount)}</Text>
              )}

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${collectedPct * 100}%` }]} />
              </View>
              <Text style={styles.progressCaption}>
                {hero.totalAmount > 0 ? `${Math.round(collectedPct * 100)}% collected` : 'No billing in this period yet'}
              </Text>
            </>
          )}
        </LinearGradient>

        {/* ---------- Floating stats card ---------- */}
        {canSeeMoney && (
          <View style={[styles.statsCard, Shadows.medium]}>
            <StatCell icon={ClipboardList} tint={Colors.info} label="Orders" value={String(hero.count)} />
            <View style={styles.statDivider} />
            <StatCell icon={IndianRupee} tint={Colors.success} label="Collected" value={formatINRCompact(hero.collected)} />
            <View style={styles.statDivider} />
            <StatCell icon={Flame} tint={Colors.error} label="Pending" value={formatINRCompact(hero.pending)} />
          </View>
        )}

        <View style={styles.body}>
          {/* ---------- Quick actions ---------- */}
          {quickActions.length > 0 && (
            <>
              <SectionHeader title="Quick actions" />
              <View style={styles.actionsRow}>
                {quickActions.map((a) => (
                  <PressableScale key={a.key} onPress={a.onPress} style={styles.actionItem} scaleTo={0.92}>
                    {a.primary ? (
                      <LinearGradient colors={Gradients.brand} style={[styles.actionIcon, Shadows.brandGlow]}>
                        <a.icon size={24} color={Colors.white} strokeWidth={2.4} />
                      </LinearGradient>
                    ) : (
                      <View style={[styles.actionIcon, { backgroundColor: a.bg }]}>
                        <a.icon size={22} color={a.tint} strokeWidth={2.1} />
                      </View>
                    )}
                    <Text style={styles.actionLabel} numberOfLines={1}>{a.label}</Text>
                  </PressableScale>
                ))}
              </View>
            </>
          )}

          {/* ---------- Business overview ---------- */}
          {(canViewOrders || canViewCustomers || canViewMenu || canSeeMoney) && (
            <>
              <SectionHeader title="Business overview" style={{ marginTop: 28 }} />
              <View style={styles.tileGrid}>
                {canViewOrders && (
                  <OverviewTile icon={Flame} tint={Colors.primary} bg={Colors.primaryLight} label="Active orders" value={String(counts.active)}
                    onPress={() => navigation.navigate('Orders', { screen: 'OrdersHome' })} />
                )}
                {canViewCustomers && (
                  <OverviewTile icon={Users} tint={Colors.info} bg={Colors.infoLight} label="Customers" value={String(counts.customers)}
                    onPress={hasPermission(user?.role, Permissions.MANAGE_CUSTOMERS) ? () => navigation.navigate('MoreStack', { screen: 'Customers' }) : undefined} />
                )}
                {canViewMenu && (
                  <OverviewTile icon={UtensilsCrossed} tint={Colors.success} bg={Colors.successLight} label="Menu items" value={String(counts.menuItems)}
                    onPress={() => navigation.navigate('MoreStack', { screen: 'Stock' })} />
                )}
                {canSeeMoney && (
                  <OverviewTile icon={Wallet} tint={Colors.warning} bg={Colors.warningLight} label="Outstanding" value={formatINRCompact(counts.outstanding)}
                    onPress={hasPermission(user?.role, Permissions.VIEW_BILLS_TAB) ? () => navigation.navigate('Bills') : undefined} />
                )}
              </View>
            </>
          )}

          {/* ---------- Upcoming events ---------- */}
          {canViewOrders && (
            <>
              <SectionHeader
                title="Upcoming events"
                actionLabel={upcoming.length ? 'See all' : undefined}
                onAction={() =>
                  canViewCalendar
                    ? navigation.navigate('MoreStack', { screen: 'EventCalendar' })
                    : navigation.navigate('Orders', { screen: 'OrdersHome' })
                }
                style={{ marginTop: 28 }}
              />
              {upcoming.length === 0 ? (
                <Card>
                  <EmptyState icon={CalendarDays} title="No upcoming events" message="New bookings with a future event date will show up here." />
                </Card>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: Spacing.screen }} style={{ marginHorizontal: -Spacing.screen, paddingLeft: Spacing.screen }}>
                  {upcoming.map((o: any) => (
                    <UpcomingCard key={o.id} order={o} onPress={() => openOrder(o)} />
                  ))}
                </ScrollView>
              )}
            </>
          )}

          {/* ---------- Recent orders ---------- */}
          {canViewOrders && (
            <>
              <SectionHeader
                title="Recent orders"
                actionLabel={recentOrders.length ? 'View all' : undefined}
                onAction={() => navigation.navigate('Orders', { screen: 'OrdersHome' })}
                style={{ marginTop: 28 }}
              />
              <Card style={{ paddingVertical: 4 }}>
                {loading ? (
                  [0, 1, 2].map((i) => (
                    <View key={i} style={[styles.recentRow, { gap: 12 }]}>
                      <Skeleton width={40} height={40} radius={20} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <Skeleton width="55%" height={13} />
                        <Skeleton width="35%" height={11} />
                      </View>
                    </View>
                  ))
                ) : recentOrders.length === 0 ? (
                  <EmptyState icon={ClipboardList} title="No orders yet" message="Create your first order to get started."
                    actionLabel={canCreateOrder ? 'Create order' : undefined} onAction={() => navigation.navigate('Orders', { screen: 'NewOrder' })} />
                ) : (
                  recentOrders.map((o: any, idx: number) => (
                    <Pressable key={o.id || idx} onPress={() => openOrder(o)} style={({ pressed }) => [styles.recentRow, idx < recentOrders.length - 1 && styles.recentDivider, pressed && { opacity: 0.6 }]}>
                      <Avatar name={o.customer?.name} size={42} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.recentName} numberOfLines={1}>{o.customer?.name || 'Walk-in customer'}</Text>
                        <Text style={styles.recentMeta} numberOfLines={1}>
                          #{String(o.id || '').slice(-6).toUpperCase()} · {formatShortDate(o.eventDate || o.createdAt)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        {canSeeMoney && <Text style={styles.recentAmount}>{formatINR(o.totalAmount)}</Text>}
                        <StatusBadge status={o.status} size="sm" />
                      </View>
                    </Pressable>
                  ))
                )}
              </Card>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

/* ---------------- Sub-components ---------------- */

const StatCell = ({ icon: Icon, tint, label, value }: any) => (
  <View style={styles.statCell}>
    <View style={styles.statLabelRow}>
      <Icon size={13} color={tint} strokeWidth={2.4} />
      <Text style={styles.statLabel}>{label}</Text>
    </View>
    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
  </View>
);

const OverviewTile = ({ icon: Icon, tint, bg, label, value, onPress }: any) => (
  <PressableScale onPress={onPress} style={styles.tile} scaleTo={0.96}>
    <View style={styles.tileHeader}>
      <View style={[styles.tileIcon, { backgroundColor: bg }]}>
        <Icon size={18} color={tint} strokeWidth={2.4} />
      </View>
      {onPress && <ChevronRight size={15} color={Colors.textTertiary} />}
    </View>
    <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
  </PressableScale>
);

const UpcomingCard = ({ order, onPress }: any) => {
  const d = new Date(order.eventDate);
  const today = new Date();
  const diffDays = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(today).setHours(0, 0, 0, 0)) / 86400000);
  const when = diffDays === 0 ? 'Today' : diffDays === 1 ? 'Tomorrow' : `In ${diffDays} days`;
  return (
    <PressableScale onPress={onPress} style={styles.upcomingCard} scaleTo={0.97}>
      <View style={styles.upcomingTop}>
        <View style={styles.dateBlock}>
          <Text style={styles.dateBlockMonth}>{d.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</Text>
          <Text style={styles.dateBlockDay}>{d.getDate()}</Text>
        </View>
        <View style={[styles.whenPill, diffDays <= 1 && { backgroundColor: Colors.errorLight }]}>
          <Text style={[styles.whenText, diffDays <= 1 && { color: Colors.error }]}>{when}</Text>
        </View>
      </View>
      <Text style={styles.upcomingName} numberOfLines={1}>{order.eventName || order.customer?.name || 'Catering event'}</Text>
      <Text style={styles.upcomingSub} numberOfLines={1}>{order.eventName ? order.customer?.name : `${order.items?.length || 0} items`}</Text>
      {!!(order.venue || order.address) && (
        <View style={styles.venueRow}>
          <MapPin size={12} color={Colors.textTertiary} />
          <Text style={styles.venueText} numberOfLines={1}>{order.venue || order.address}</Text>
        </View>
      )}
    </PressableScale>
  );
};

/* ---------------- Styles ---------------- */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  fixedHeader: { paddingHorizontal: Spacing.screen, paddingBottom: 12, zIndex: 2 },

  hero: {
    paddingHorizontal: Spacing.screen,
    paddingBottom: 48,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  heroDecorA: {
    position: 'absolute', width: 220, height: 220, borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.06)', top: -60, right: -60,
  },
  heroDecorB: {
    position: 'absolute', width: 160, height: 160, borderRadius: 80,
    backgroundColor: 'rgba(201,151,43,0.18)', bottom: -50, left: -40,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greeting: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  userName: { ...Typography.h1, color: Colors.white, marginTop: 2, textTransform: 'capitalize' },
  logoBadge: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: Colors.white,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.secondary,
  },
  headerLogo: { width: 34, height: 34, borderRadius: 17, resizeMode: 'contain' },
  bellBtn: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute', top: -2, right: -2, minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10,
    backgroundColor: Colors.secondary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: Colors.primaryDark,
  },
  bellBadgeText: { color: Colors.white, fontSize: 10, fontWeight: '800' },

  segmentRow: { gap: 8, marginTop: 18, paddingRight: 8 },
  segment: {
    paddingHorizontal: 13, height: 30, borderRadius: Radii.pill, justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  segmentActive: { backgroundColor: Colors.white, borderColor: Colors.white },
  segmentText: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  segmentTextActive: { color: Colors.primary, fontWeight: '800' },

  monthStepper: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 10, marginTop: 12,
    backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: Radii.pill, paddingHorizontal: 6, paddingVertical: 4,
  },
  stepBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  monthStepperText: { color: Colors.white, fontWeight: '700', fontSize: 13, minWidth: 110, textAlign: 'center' },

  heroLabel: { marginTop: 18, fontSize: 12.5, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  heroValue: { ...Typography.display, fontSize: 34, color: Colors.white, marginTop: 2 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', marginTop: 14, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: Colors.secondaryLight },
  progressCaption: { marginTop: 6, fontSize: 11.5, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },

  statsCard: {
    flexDirection: 'row', backgroundColor: Colors.surface, marginHorizontal: Spacing.screen,
    marginTop: -26, borderRadius: Radii.xl, paddingVertical: 14, paddingHorizontal: 8,
    borderWidth: 1, borderColor: Colors.borderLight, ...Shadows.medium,
  },
  statCell: { flex: 1, alignItems: 'center', gap: 3 },
  statLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4 },
  statValue: { fontSize: 18, fontWeight: '800', color: Colors.text, letterSpacing: -0.3, marginTop: 1 },
  statDivider: { width: 1, height: 28, backgroundColor: Colors.borderLight, alignSelf: 'center' },

  body: { paddingHorizontal: Spacing.screen, paddingTop: 20 },

  actionsRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    backgroundColor: Colors.surface, borderRadius: Radii.xl,
    paddingVertical: 14, paddingHorizontal: 10,
    borderWidth: 1, borderColor: Colors.borderLight, ...Shadows.small,
  },
  actionItem: { alignItems: 'center', flex: 1, gap: 6 },
  actionIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.text, textAlign: 'center' },

  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48.2%', backgroundColor: Colors.surface, borderRadius: Radii.xl,
    padding: 14, borderWidth: 1, borderColor: Colors.borderLight, ...Shadows.small,
  },
  tileHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10,
  },
  tileIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileValue: { fontSize: 22, fontWeight: '800', color: Colors.text, letterSpacing: -0.5 },
  tileLabel: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: 3 },

  upcomingCard: {
    width: 220, backgroundColor: Colors.surface, borderRadius: Radii.xl, padding: 14,
    borderWidth: 1, borderColor: Colors.borderLight, ...Shadows.small,
  },
  upcomingTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  dateBlock: {
    width: 46, borderRadius: 12, backgroundColor: Colors.primaryLight,
    alignItems: 'center', paddingVertical: 5, borderWidth: 1, borderColor: Colors.primarySoft,
  },
  dateBlockMonth: { fontSize: 10, fontWeight: '800', color: Colors.primary, letterSpacing: 0.6 },
  dateBlockDay: { fontSize: 18, fontWeight: '800', color: Colors.primary, marginTop: -2 },
  whenPill: { backgroundColor: Colors.surfaceSubtle, borderRadius: Radii.pill, paddingHorizontal: 8, paddingVertical: 3.5 },
  whenText: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary },
  upcomingName: { fontSize: 14.5, fontWeight: '700', color: Colors.text },
  upcomingSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  venueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  venueText: { flex: 1, fontSize: 11.5, color: Colors.textTertiary },

  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  recentDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderLight },
  recentName: { fontSize: 14, fontWeight: '700', color: Colors.text },
  recentMeta: { fontSize: 11.5, color: Colors.textSecondary, marginTop: 2 },
  recentAmount: { fontSize: 14, fontWeight: '800', color: Colors.text },
});

export default HomeScreen;
