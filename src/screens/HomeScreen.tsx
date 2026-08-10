import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  Image,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
const LOGO = require('../assets/icon.png');
import {
  Users,
  ShoppingBag,
  TrendingUp,
  Clock,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  Wallet,
  Activity,
  Truck,
  Edit3
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Shadows, Radii } from '../theme/colors';
import { useGetMobileDashboardQuery } from '../services/dashboardApi';
import { useGetOrdersQuery } from '../services/orderApi';
import { useGetCustomersQuery } from '../services/customerApi';
import { useGetMenuQuery } from '../services/menuApi';
import { useAuth } from '../services/AuthContext';
import * as RBAC from '../utils/rbac';

const { width } = Dimensions.get('window');


const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const HomeScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const [timeframe, setTimeframe] = useState<'today' | 'month' | 'all' | 'custom'>('today');
  const [customMonth, setCustomMonth] = useState<number>(new Date().getMonth() + 1);
  const [customYear, setCustomYear] = useState<number>(new Date().getFullYear());

  const { 
    data: dashboardData, 
    isLoading: loadingDashboard, 
    isFetching: fetchingDashboard, 
    refetch: refetchDashboard 
  } = useGetMobileDashboardQuery(undefined, {
    refetchOnMountOrArgChange: true
  });

  const { data: allOrders = [], refetch: refetchOrders } = useGetOrdersQuery(undefined, {
    refetchOnMountOrArgChange: true
  });
  const { data: customersList = [], refetch: refetchCustomers } = useGetCustomersQuery(undefined, {
    refetchOnMountOrArgChange: true
  });
  const { data: menuList = [], refetch: refetchMenu } = useGetMenuQuery(undefined, {
    refetchOnMountOrArgChange: true
  });

  const onRefresh = () => {
    refetchDashboard();
    refetchOrders();
    refetchCustomers();
    refetchMenu();
  };

  const stats = (dashboardData as any)?.data?.overview || (dashboardData as any)?.overview;
  const rawRecentOrders = (dashboardData as any)?.data?.recentOrders || (dashboardData as any)?.recentOrders;
  const displayRecentOrders = (rawRecentOrders && rawRecentOrders.length > 0) ? rawRecentOrders : allOrders.slice(0, 5);

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });

  // Today-level calculations from allOrders
  const todayStats = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const todayOrdersList = allOrders.filter((o: any) => {
      if ((o.status || '').toLowerCase() === 'cancelled') return false;
      const dateVal = o.eventDate || o.createdAt;
      if (!dateVal) return false;
      const dStr = new Date(dateVal).toISOString().split('T')[0];
      return dStr === todayStr;
    });

    let totalAmount = 0;
    let collected = 0;
    let pending = 0;

    todayOrdersList.forEach((o: any) => {
      const total = Number(o.totalAmount || 0);
      const advance = Number(o.advancePaid || 0);
      const remaining = Number(o.remainingAmount || Math.max(0, total - advance));

      totalAmount += total;
      collected += advance;
      pending += remaining;
    });

    return {
      totalAmount,
      collected,
      pending,
      count: todayOrdersList.length,
    };
  }, [allOrders]);

  // Month-level calculations
  const monthStats = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const currentMonthOrders = allOrders.filter((o: any) => {
      if ((o.status || '').toLowerCase() === 'cancelled') return false;
      const dateVal = o.eventDate || o.createdAt;
      if (!dateVal) return false;
      const d = new Date(dateVal);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });

    let monthTotalAmount = 0;
    let monthCollected = 0;
    let monthPending = 0;

    currentMonthOrders.forEach((o: any) => {
      const total = Number(o.totalAmount || 0);
      const advance = Number(o.advancePaid || 0);
      const remaining = Number(o.remainingAmount || Math.max(0, total - advance));

      monthTotalAmount += total;
      monthCollected += advance;
      monthPending += remaining;
    });

    return {
      totalAmount: monthTotalAmount,
      collected: monthCollected,
      pending: monthPending,
      count: currentMonthOrders.length,
    };
  }, [allOrders]);

  // All time calculations
  const allTimeStats = useMemo(() => {
    let totalAmount = 0;
    let collected = 0;
    let pending = 0;

    allOrders.forEach((o: any) => {
      if ((o.status || '').toLowerCase() === 'cancelled') return;
      const total = Number(o.totalAmount || 0);
      const advance = Number(o.advancePaid || 0);
      const remaining = Number(o.remainingAmount || Math.max(0, total - advance));

      totalAmount += total;
      collected += advance;
      pending += remaining;
    });

    return {
      totalAmount,
      collected,
      pending,
      count: allOrders.length,
    };
  }, [allOrders]);

  // Custom month/year calculations
  const customStats = useMemo(() => {
    const targetOrders = allOrders.filter((o: any) => {
      if ((o.status || '').toLowerCase() === 'cancelled') return false;
      const dateVal = o.eventDate || o.createdAt;
      if (!dateVal) return false;
      const d = new Date(dateVal);
      return (d.getMonth() + 1) === customMonth && d.getFullYear() === customYear;
    });

    let customTotalAmount = 0;
    let customCollected = 0;
    let customPending = 0;

    targetOrders.forEach((o: any) => {
      const total = Number(o.totalAmount || 0);
      const advance = Number(o.advancePaid || 0);
      const remaining = Number(o.remainingAmount || Math.max(0, total - advance));

      customTotalAmount += total;
      customCollected += advance;
      customPending += remaining;
    });

    return {
      totalAmount: customTotalAmount,
      collected: customCollected,
      pending: customPending,
      count: targetOrders.length,
    };
  }, [allOrders, customMonth, customYear]);

  // Fallbacks for Overview Cards
  const displayCustomersCount = stats?.customers !== undefined && stats.customers > 0 ? stats.customers : customersList.length;
  const displayMenuItemsCount = stats?.menuItems !== undefined && stats.menuItems > 0 ? stats.menuItems : menuList.length;
  const displayActiveOrdersCount = stats?.activeOrders !== undefined && stats.activeOrders > 0 ? stats.activeOrders : allOrders.filter((o: any) => {
    const st = (o.status || '').toUpperCase();
    return st === 'PENDING' || st === 'IN_PROGRESS' || st === 'IN PROGRESS' || st === 'PREPARING';
  }).length;
  const displayPendingBillsAmount = stats?.outstanding !== undefined && stats.outstanding > 0 ? stats.outstanding : allTimeStats.pending;

  // Dynamic values depending on selected timeframe
  const activeHeroData = useMemo(() => {
    if (timeframe === 'month') {
      return {
        label: "THIS MONTH'S REVENUE",
        totalAmount: monthStats.totalAmount,
        ordersCount: monthStats.count,
        collected: monthStats.collected,
        pending: monthStats.pending,
        ordersLabel: "Month Orders",
      };
    } else if (timeframe === 'all') {
      return {
        label: "ALL TIME REVENUE",
        totalAmount: allTimeStats.totalAmount,
        ordersCount: allTimeStats.count,
        collected: allTimeStats.collected,
        pending: allTimeStats.pending,
        ordersLabel: "Total Orders",
      };
    } else if (timeframe === 'custom') {
      const monthLabel = FULL_MONTH_NAMES[customMonth - 1]?.toUpperCase() || 'CUSTOM';
      return {
        label: `${monthLabel} ${customYear} REVENUE`,
        totalAmount: customStats.totalAmount,
        ordersCount: customStats.count,
        collected: customStats.collected,
        pending: customStats.pending,
        ordersLabel: "Custom Orders",
      };
    } else {
      const heroTotal = (stats?.todayTotalAmount !== undefined && stats.todayTotalAmount > 0) ? stats.todayTotalAmount : todayStats.totalAmount;
      const heroCollected = (stats?.todayRevenue !== undefined && stats.todayRevenue > 0) ? stats.todayRevenue : todayStats.collected;
      const heroPending = (stats?.todayPendingAmount !== undefined && stats.todayPendingAmount > 0) ? stats.todayPendingAmount : todayStats.pending;
      const heroCount = (stats?.todayOrders !== undefined && stats.todayOrders > 0) ? stats.todayOrders : todayStats.count;

      return {
        label: "TODAY'S REVENUE",
        totalAmount: heroTotal,
        ordersCount: heroCount,
        collected: heroCollected,
        pending: heroPending,
        ordersLabel: "Today's Orders",
      };
    }
  }, [timeframe, stats, todayStats, monthStats, allTimeStats, customStats, customMonth, customYear]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={fetchingDashboard}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Custom Header Bar */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>GOOD MORNING</Text>
            <Text style={styles.userName}>{user?.username || 'Alex Rivera'}</Text>
          </View>
          <View style={styles.logoBadge}>
             <Image source={LOGO} style={styles.headerLogo} />
          </View>
        </View>
        <Text style={styles.subGreeting}>Your logistics pipeline is running smoothly today with {displayActiveOrdersCount} active routes.</Text>

        <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>Daily Overview</Text>
        <View style={[styles.overviewCard, Shadows.medium]}>
           <View style={styles.overviewTopRow}>
              <View style={styles.overviewLogoWrapper}>
                 <Image source={LOGO} style={styles.overviewMiniLogo} />
              </View>
              <View style={styles.trendBadge}>
                 <Text style={styles.trendText}>+12.5%</Text>
              </View>
           </View>
           <Text style={styles.overviewSubtitle}>REVENUE TODAY</Text>
           <Text style={styles.overviewTitle}>₹{Number(activeHeroData.totalAmount || 0).toLocaleString('en-IN')}</Text>
           
           <View style={styles.chartPlaceholder}>
              <View style={styles.chartLine} />
           </View>
           
           <View style={styles.overviewBottomRow}>
              <View style={styles.overviewStatItem}>
                 <View style={styles.overviewStatIconWrapper}>
                    <ShoppingBag size={14} color={Colors.primary} />
                 </View>
                 <View>
                   <Text style={styles.overviewStatLabel}>Total Orders</Text>
                   <Text style={styles.overviewStatValue}>{activeHeroData.ordersCount}</Text>
                 </View>
              </View>
              
              <View style={styles.overviewStatItem}>
                 <View style={styles.overviewStatIconWrapperRed}>
                    <Truck size={14} color={Colors.error} />
                 </View>
                 <View>
                   <Text style={styles.overviewStatLabel}>Pending</Text>
                   <Text style={styles.overviewStatValue}>{activeHeroData.pending}</Text>
                 </View>
              </View>
           </View>
        </View>

        <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>Quick Actions</Text>
        <View style={styles.actionsGridNew}>
           <TouchableOpacity 
              style={[styles.actionCardNew, styles.actionCardPrimary, Shadows.goldGlow]} 
              onPress={() => navigation.navigate('Orders', { screen: 'NewOrder' })}
              activeOpacity={0.8}
           >
              <ShoppingBag size={24} color={Colors.white} />
              <Text style={styles.actionTitlePrimary}>New Order</Text>
           </TouchableOpacity>
           
           <TouchableOpacity 
              style={[styles.actionCardNew, Shadows.small]} 
              onPress={() => navigation.navigate('MoreStack', { screen: 'Expenses' })}
              activeOpacity={0.8}
           >
              <Wallet size={24} color={Colors.textTertiary} />
              <Text style={styles.actionTitleNew}>Expense</Text>
           </TouchableOpacity>
           
           <TouchableOpacity 
              style={[styles.actionCardNew, Shadows.small]} 
              onPress={() => navigation.navigate('MoreStack', { screen: 'Customers' })}
              activeOpacity={0.8}
           >
              <Users size={24} color={Colors.textTertiary} />
              <Text style={styles.actionTitleNew}>Customer</Text>
           </TouchableOpacity>
        </View>

        <View style={[styles.insightCard, Shadows.medium]}>
           <View style={styles.insightIconWrapper}>
              <Activity size={20} color={Colors.secondary} />
           </View>
           <View style={styles.insightTextWrapper}>
              <Text style={styles.insightTitle}>LOGIC INSIGHT</Text>
              <Text style={styles.insightDesc}>Optimizing 3 routes could save 12% in fuel costs this week.</Text>
           </View>
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>
    </SafeAreaView>
  );
};const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 40,
  },
  greeting: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1,
    marginBottom: 2,
  },
  userName: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  subGreeting: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 8,
    marginBottom: 20,
  },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.secondary,
    ...Shadows.goldGlow,
  },
  headerLogo: {
    width: 32,
    height: 32,
    resizeMode: 'contain',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.2,
  },
  overviewCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  overviewTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  overviewLogoWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceSubtle,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  overviewMiniLogo: {
    width: 20,
    height: 20,
    resizeMode: 'contain',
  },
  trendBadge: {
    backgroundColor: Colors.secondaryLight + '40',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  trendText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.text,
  },
  overviewSubtitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textTertiary,
    letterSpacing: 0.8,
  },
  overviewTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: Colors.primary,
    letterSpacing: -0.5,
    marginTop: 4,
  },
  chartPlaceholder: {
    height: 60,
    marginTop: 10,
    marginBottom: 10,
    justifyContent: 'center',
  },
  chartLine: {
    height: 3,
    backgroundColor: Colors.primary,
    borderRadius: 2,
    width: '100%',
    opacity: 0.5,
  },
  overviewBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 16,
    marginTop: 10,
  },
  overviewStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  overviewStatIconWrapper: {
    backgroundColor: Colors.secondaryLight + '30',
    padding: 8,
    borderRadius: Radii.md,
  },
  overviewStatIconWrapperRed: {
    backgroundColor: Colors.errorLight + '50',
    padding: 8,
    borderRadius: Radii.md,
  },
  overviewStatLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  overviewStatValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  actionsGridNew: {
    flexDirection: 'row',
    gap: 12,
  },
  actionCardNew: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  actionCardPrimary: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  actionTitleNew: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.text,
  },
  actionTitlePrimary: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.white,
  },
  insightCard: {
    backgroundColor: Colors.text,
    borderRadius: Radii.lg,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    gap: 16,
  },
  insightIconWrapper: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 12,
    borderRadius: Radii.md,
  },
  insightTextWrapper: {
    flex: 1,
  },
  insightTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.secondary,
    letterSpacing: 1,
    marginBottom: 4,
  },
  insightDesc: {
    fontSize: 13,
    color: Colors.white,
    fontWeight: '500',
    lineHeight: 18,
  },
});

export default HomeScreen;
