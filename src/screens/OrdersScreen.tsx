import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  SectionList,
  RefreshControl,
  ScrollView,
  Alert,
  Platform,
  Modal,
  Pressable,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Plus,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Calendar,
  Pencil,
  Trash2,
  SlidersHorizontal,
  X,
  MapPin,
  UtensilsCrossed,
  ClipboardList,
} from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../theme/colors';
import { useGetOrdersQuery, useDeleteOrderMutation } from '../services/orderApi';
import { useGetCustomersQuery } from '../services/customerApi';
import { useToast } from '../components/Toast';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { Order } from '../types';
import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  IconButton,
  PressableScale,
  ScreenHeader,
  SearchBar,
  SkeletonCard,
  StatusBadge,
  formatINR,
  formatINRCompact,
} from '../components/ui';


const STATUS_FILTERS = ['ALL', 'QUOTATION', 'PENDING', 'IN PROGRESS', 'COMPLETED', 'CANCELLED'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PAYMENT_FILTERS = [
  { label: 'All Payments', value: 'ALL' },
  { label: 'Fully Paid', value: 'PAID' },
  { label: 'Partial / Due', value: 'PARTIAL' },
  { label: 'Unpaid', value: 'UNPAID' }
];
const TYPE_FILTERS = [
  { label: 'All Types', value: 'ALL' },
  { label: 'Event Catering', value: 'EVENT' },
  { label: 'Lunch Pack', value: 'LUNCH_PACK' }
];

const OrdersScreen = ({ navigation, route }: any) => {
  const { showToast } = useToast();
  const { user } = useAuth();
  // Supervisors get a read-only list with no money anywhere
  const canSeeMoney = hasPermission(user?.role, Permissions.VIEW_FINANCIALS);
  const canManage = hasPermission(user?.role, Permissions.MANAGE_ORDERS);
  const canCreate = hasPermission(user?.role, Permissions.CREATE_ORDER);
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFiltersVisible, setIsFiltersVisible] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<number>(0);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'PAID' | 'PARTIAL' | 'UNPAID'>('ALL');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'ALL' | 'EVENT' | 'LUNCH_PACK'>('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});

  const toggleMonthCollapse = useCallback((monthTitle: string) => {
    setCollapsedMonths(prev => ({
      ...prev,
      [monthTitle]: !prev[monthTitle]
    }));
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Immediately reset month collapse toggles and filter drawer when entering/changing screen
      setCollapsedMonths({});
      setIsFiltersVisible(false);
    }, [])
  );

  // Opened from a customer's "Orders" button: show that customer's orders across all years,
  // then clear the param so a later visit to the tab starts unfiltered.
  const incomingCustomerId: string | undefined = route?.params?.customerId;
  useEffect(() => {
    if (!incomingCustomerId) return;
    setSelectedCustomerId(incomingCustomerId);
    setSelectedYear(0);
    setSelectedMonth(0);
    setSelectedDate('');
    setSelectedFilter('ALL');
    navigation.setParams({ customerId: undefined });
  }, [incomingCustomerId, navigation]);

  const {
    data: orders = [],
    isLoading,
    isFetching, 
    error,
    refetch 
  } = useGetOrdersQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const { data: customers = [] } = useGetCustomersQuery();

  const [deleteOrder, { isLoading: isDeleting }] = useDeleteOrderMutation();

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedFilter !== 'ALL') count++;
    if (selectedMonth > 0) count++;
    if (selectedYear !== new Date().getFullYear()) count++;
    if (paymentFilter !== 'ALL') count++;
    if (orderTypeFilter !== 'ALL') count++;
    if (selectedCustomerId) count++;
    if (selectedDate) count++;
    return count;
  }, [selectedFilter, selectedMonth, selectedYear, paymentFilter, orderTypeFilter, selectedCustomerId, selectedDate]);

  const resetFilters = () => {
    setSelectedFilter('ALL');
    setSelectedMonth(0);
    setSelectedYear(new Date().getFullYear());
    setPaymentFilter('ALL');
    setOrderTypeFilter('ALL');
    setSelectedCustomerId('');
    setSelectedDate('');
    setSearchQuery('');
  };

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleSearch = useCallback((text: string) => {
    setSearchQuery(text);
  }, []);

  const handleDeleteOrder = (order: Order) => {
    Alert.alert(
      'Delete Order',
      `Are you sure you want to delete Order #${order.id.slice(-6).toUpperCase()}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive', 
          onPress: async () => {
            try {
              await deleteOrder(order.id).unwrap();
              showToast('Order deleted successfully', 'success');
            } catch (err) {
              Alert.alert('Error', 'Failed to delete order');
            }
          }
        }
      ]
    );
  };

  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      // 1. Search Query
      const query = searchQuery.toLowerCase().trim();
      if (query) {
        const matchId = order.id?.toLowerCase().includes(query);
        const matchCustomer = order.customer?.name?.toLowerCase().includes(query);
        const matchPhone = order.customer?.phone?.includes(query);
        const matchVenue = (order as any).venue?.toLowerCase().includes(query) || (order as any).eventName?.toLowerCase().includes(query);
        if (!matchId && !matchCustomer && !matchPhone && !matchVenue) return false;
      }

      // 2. Specific Customer Filter
      if (selectedCustomerId) {
        const custId = order.customerId || order.customer?.id;
        if (custId !== selectedCustomerId) return false;
      }

      // 3. Exact Event Date Filter (timezone-safe local YYYY-MM-DD)
      if (selectedDate) {
        const dateVal = (order as any).eventDate || order.createdAt;
        if (!dateVal) return false;
        const s = String(dateVal).trim();
        const lit = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
        let orderDateStr = '';
        if (lit) {
          orderDateStr = `${lit[1]}-${lit[2]}-${lit[3]}`;
        } else {
          const parsed = new Date(s);
          if (isNaN(parsed.getTime())) return false;
          orderDateStr = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
        }
        if (orderDateStr !== selectedDate) return false;
      }

      // 4. Status Filter
      const status = (order.status || '').toUpperCase();
      if (selectedFilter !== 'ALL') {
        if (selectedFilter === 'IN PROGRESS') {
          if (status !== 'IN_PROGRESS' && status !== 'IN PROGRESS' && status !== 'PREPARING') return false;
        } else if (selectedFilter === 'COMPLETED') {
          if (status !== 'COMPLETED' && status !== 'DELIVERED') return false;
        } else if (status !== selectedFilter) {
          return false;
        }
      }

      // 5. Month & Year Filter (if exact date is not picked)
      if (!selectedDate && (selectedMonth > 0 || selectedYear > 0)) {
        const dateVal = (order as any).eventDate || order.createdAt;
        if (!dateVal) return false;
        const eventDate = new Date(dateVal);
        if (isNaN(eventDate.getTime())) return false;
        if (selectedMonth > 0 && (eventDate.getMonth() + 1) !== selectedMonth) return false;
        if (selectedYear > 0 && eventDate.getFullYear() !== selectedYear) return false;
      }

      // 6. Payment Status Filter
      if (paymentFilter !== 'ALL') {
        const total = Number(order.totalAmount || 0);
        const advance = Number((order as any).advancePaid || 0);
        const rawRemaining = (order as any).remainingAmount;
        const remaining = rawRemaining != null ? Math.max(0, Number(rawRemaining)) : Math.max(0, total - advance);

        if (paymentFilter === 'PAID') {
          if (remaining > 0 || total === 0) return false;
        } else if (paymentFilter === 'PARTIAL') {
          if (advance <= 0 || remaining <= 0) return false;
        } else if (paymentFilter === 'UNPAID') {
          if (advance > 0) return false;
        }
      }

      // 7. Order Type Filter
      if (orderTypeFilter !== 'ALL') {
        const type = ((order as any).orderType || 'EVENT').toUpperCase();
        if (type !== orderTypeFilter) return false;
      }

      return true;
    });
  }, [orders, searchQuery, selectedFilter, selectedMonth, selectedYear, paymentFilter, orderTypeFilter, selectedCustomerId, selectedDate]);

  const groupedOrdersByMonth = useMemo(() => {
    // Sort orders descending by event date (or createdAt)
    const sorted = [...filteredOrders].sort((a, b) => {
      const dA = new Date((a as any).eventDate || a.createdAt || 0).getTime();
      const dB = new Date((b as any).eventDate || b.createdAt || 0).getTime();
      return dB - dA;
    });

    const now = new Date();
    const map: Record<string, { title: string; monthName: string; yearName: string; shortMonth: string; isCurrentMonth: boolean; data: Order[] }> = {};

    sorted.forEach(order => {
      const dVal = (order as any).eventDate || order.createdAt;
      let monthName = 'Other';
      let yearName = '';
      let shortMonth = 'DATE';
      let isCurrentMonth = false;

      if (dVal) {
        const d = new Date(dVal);
        if (!isNaN(d.getTime())) {
          monthName = d.toLocaleDateString('en-IN', { month: 'long' });
          yearName = `${d.getFullYear()}`;
          shortMonth = d.toLocaleDateString('en-IN', { month: 'short' });
          isCurrentMonth = (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth());
        }
      }

      const title = `${monthName} ${yearName}`.trim();

      if (!map[title]) {
        map[title] = {
          title,
          monthName,
          yearName,
          shortMonth,
          isCurrentMonth,
          data: [],
        };
      }
      map[title].data.push(order);
    });

    return Object.values(map);
  }, [filteredOrders]);

  const sectionListItems = useMemo(() => {
    return groupedOrdersByMonth.map(group => {
      const isCollapsed = !!collapsedMonths[group.title];
      return {
        ...group,
        data: isCollapsed ? [] : group.data,
        rawOrders: group.data,
        totalCount: group.data.length,
        isCollapsed
      };
    });
  }, [groupedOrdersByMonth, collapsedMonths]);


  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: orders.length };
    orders.forEach((o) => {
      const s = (o.status || '').toUpperCase();
      const key = ['IN_PROGRESS', 'IN PROGRESS', 'PREPARING'].includes(s)
        ? 'IN PROGRESS'
        : ['COMPLETED', 'DELIVERED'].includes(s)
        ? 'COMPLETED'
        : s;
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [orders]);

  // Advanced filters live in the sheet; the status chip row is counted separately.
  const sheetFilterCount = activeFilterCount - (selectedFilter !== 'ALL' ? 1 : 0);
  const hasAnyFilter = activeFilterCount > 0 || searchQuery.length > 0;

  const renderOrderItem = ({ item }: { item: Order }) => {
    const eventDateVal = (item as any).eventDate || item.createdAt;
    const formattedEventDate = eventDateVal
      ? new Date(eventDateVal).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Date N/A';
    const eventTitle = (item as any).eventName;
    const venue = (item as any).venue || (item as any).address;
    const total = Number(item.totalAmount || 0);
    const advance = Number((item as any).advancePaid || 0);
    const due = Number((item as any).remainingAmount ?? Math.max(0, total - advance));
    const paidPct = total > 0 ? Math.min(1, advance / total) : 0;
    const safeItems = Array.isArray(item.items) ? item.items : [];
    const itemNames = safeItems.map((i: any) => i.menuItem?.name || i.name || 'Item').join(', ');

    return (
      <PressableScale
        style={styles.orderCard}
        onPress={() => navigation.navigate('OrderDetail', { order: item })}
        scaleTo={0.985}
      >
        <View style={styles.cardTop}>
          <Avatar name={item.customer?.name} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.customerName} numberOfLines={1}>{item.customer?.name || 'Walk-in customer'}</Text>
            <Text style={styles.orderMeta} numberOfLines={1}>
              #{item.id.slice(-6).toUpperCase()}{eventTitle ? ` · ${eventTitle}` : ''}
            </Text>
          </View>
          <StatusBadge status={item.status} />
        </View>

        <View style={styles.detailBlock}>
          <View style={styles.detailRow}>
            <Calendar size={14} color={Colors.textTertiary} />
            <Text style={styles.detailText}>{formattedEventDate}</Text>
          </View>
          {!!venue && (
            <View style={styles.detailRow}>
              <MapPin size={14} color={Colors.textTertiary} />
              <Text style={styles.detailText} numberOfLines={1}>{venue}</Text>
            </View>
          )}
          <View style={styles.detailRow}>
            <UtensilsCrossed size={14} color={Colors.textTertiary} />
            <Text style={styles.detailText} numberOfLines={1}>
              <Text style={{ fontWeight: '700', color: Colors.text }}>
                {safeItems.length} {safeItems.length === 1 ? 'item' : 'items'}
              </Text>
              {itemNames ? ` · ${itemNames}` : ''}
            </Text>
          </View>
        </View>

        {(canSeeMoney || canManage) && (
        <View style={styles.cardFooter}>
          {canSeeMoney ? (
          <View style={{ flex: 1 }}>
            <Text style={styles.priceValue}>{formatINR(total)}</Text>
            <View style={styles.payTrack}>
              <View style={[styles.payFill, { width: `${paidPct * 100}%`, backgroundColor: due > 0 ? Colors.warning : Colors.success }]} />
            </View>
            <Text style={styles.payCaption}>
              {total === 0 ? 'Not billed yet' : due > 0 ? `${formatINRCompact(advance)} paid · ${formatINRCompact(due)} due` : 'Fully paid'}
            </Text>
          </View>
          ) : <View style={{ flex: 1 }} />}
          {canManage && (
          <View style={styles.cardActions}>
            <PressableScale
              style={styles.cardActionBtn}
              onPress={() => navigation.navigate('NewOrder', { orderToEdit: item })}
              accessibilityLabel="Edit order"
              hitSlop={4}
            >
              <Pencil size={16} color={Colors.text} strokeWidth={2.1} />
            </PressableScale>
            <PressableScale
              style={[styles.cardActionBtn, { backgroundColor: Colors.errorLight, borderColor: Colors.errorLight }]}
              onPress={() => handleDeleteOrder(item)}
              accessibilityLabel="Delete order"
              hitSlop={4}
            >
              <Trash2 size={16} color={Colors.error} strokeWidth={2.1} />
            </PressableScale>
          </View>
          )}
        </View>
        )}
      </PressableScale>
    );
  };

  const statusLabel = (f: string) => (f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase());

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Orders"
        subtitle={`${filteredOrders.length} of ${orders.length} orders`}
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        right={
          canCreate ? (
            <PressableScale style={styles.newBtn} onPress={() => navigation.navigate('NewOrder')} accessibilityLabel="Create new order">
              <Plus size={18} color={Colors.white} strokeWidth={2.6} />
              <Text style={styles.newBtnText}>New</Text>
            </PressableScale>
          ) : undefined
        }
      >
        <View style={styles.searchRow}>
          <SearchBar
            style={{ flex: 1 }}
            value={searchQuery}
            onChangeText={handleSearch}
            placeholder="Search name, phone, venue or ID"
          />
          <IconButton
            icon={SlidersHorizontal}
            onPress={() => setIsFiltersVisible(true)}
            active={sheetFilterCount > 0}
            badge={sheetFilterCount}
            accessibilityLabel="Open filters"
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={{ marginHorizontal: -Spacing.screen }}
        >
          {STATUS_FILTERS.map((filter) => (
            <Chip
              key={filter}
              label={statusLabel(filter)}
              active={selectedFilter === filter}
              count={statusCounts[filter] || 0}
              onPress={() => setSelectedFilter(filter)}
            />
          ))}
        </ScrollView>
      </ScreenHeader>

      {isLoading ? (
        <View style={styles.listContainer}>
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </View>
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load orders"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <SectionList
          sections={sectionListItems}
          renderItem={renderOrderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }: any) => {
            const { title, monthName, yearName, isCurrentMonth, rawOrders, totalCount, isCollapsed } = section;
            const totalMonthRevenue = rawOrders.reduce((acc: number, order: any) => acc + Number(order.totalAmount || 0), 0);
            return (
              <Pressable style={styles.monthHeader} onPress={() => toggleMonthCollapse(title)} hitSlop={4}>
                <View style={styles.monthHeaderLeft}>
                  <Text style={styles.monthTitle}>{monthName} {yearName}</Text>
                  {isCurrentMonth && (
                    <View style={styles.nowPill}>
                      <Text style={styles.nowPillText}>THIS MONTH</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.monthMeta}>
                  {totalCount} {totalCount === 1 ? 'order' : 'orders'}{canSeeMoney ? ` · ${formatINRCompact(totalMonthRevenue)}` : ''}
                </Text>
                {isCollapsed ? (
                  <ChevronRight size={18} color={Colors.textTertiary} />
                ) : (
                  <ChevronDown size={18} color={Colors.textSecondary} />
                )}
              </Pressable>
            );
          }}
          refreshControl={
            <RefreshControl refreshing={isFetching} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={ClipboardList}
              title="No orders found"
              message={hasAnyFilter ? 'Try changing your search or filters.' : 'Orders you create will appear here.'}
              actionLabel={hasAnyFilter ? 'Clear filters' : canCreate ? 'Create order' : undefined}
              onAction={hasAnyFilter ? resetFilters : () => navigation.navigate('NewOrder')}
            />
          }
        />
      )}

      <FilterSheet
        visible={isFiltersVisible}
        onClose={() => setIsFiltersVisible(false)}
        resultCount={filteredOrders.length}
        onReset={resetFilters}
        canReset={hasAnyFilter}
      >
        <Text style={styles.filterGroupLabel}>Event date</Text>
        <View style={styles.chipWrap}>
          <Chip
            icon={Calendar}
            label={
              selectedDate
                ? new Date(selectedDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                : 'Pick a date'
            }
            active={!!selectedDate}
            onPress={() => setShowDatePicker(true)}
          />
          {!!selectedDate && <Chip icon={X} label="Clear" onPress={() => setSelectedDate('')} />}
        </View>
        {showDatePicker && (
          <DateTimePicker
            value={selectedDate ? new Date(selectedDate) : new Date()}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(event: any, date?: Date) => {
              setShowDatePicker(false);
              if (date && event.type !== 'dismissed') {
                const localKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                setSelectedDate(localKey);
              }
            }}
          />
        )}

        <Text style={styles.filterGroupLabel}>Month & year</Text>
        <View style={styles.yearRow}>
          <Pressable
            onPress={() => setSelectedYear((y) => (y === 0 ? new Date().getFullYear() - 1 : y - 1))}
            style={styles.yearNavBtn}
            hitSlop={8}
          >
            <ChevronLeft size={16} color={Colors.text} />
          </Pressable>
          <Text style={styles.yearNavText}>{selectedYear === 0 ? 'All years' : selectedYear}</Text>
          <Pressable
            onPress={() => setSelectedYear((y) => (y === 0 ? new Date().getFullYear() : y + 1))}
            style={styles.yearNavBtn}
            hitSlop={8}
          >
            <ChevronRight size={16} color={Colors.text} />
          </Pressable>
        </View>
        <View style={styles.chipWrap}>
          <Chip label="All months" active={selectedMonth === 0} onPress={() => setSelectedMonth(0)} />
          {MONTH_NAMES.map((m, idx) => (
            <Chip key={m} label={m} active={selectedMonth === idx + 1} onPress={() => setSelectedMonth(idx + 1)} />
          ))}
        </View>

        {canSeeMoney && (
          <>
            <Text style={styles.filterGroupLabel}>Payment</Text>
            <View style={styles.chipWrap}>
              {PAYMENT_FILTERS.map((pf) => (
                <Chip key={pf.value} label={pf.label} active={paymentFilter === pf.value} onPress={() => setPaymentFilter(pf.value as any)} />
              ))}
            </View>
          </>
        )}

        <Text style={styles.filterGroupLabel}>Catering type</Text>
        <View style={styles.chipWrap}>
          {TYPE_FILTERS.map((tf) => (
            <Chip key={tf.value} label={tf.label} active={orderTypeFilter === tf.value} onPress={() => setOrderTypeFilter(tf.value as any)} />
          ))}
        </View>

        {customers && customers.length > 0 && (
          <>
            <Text style={styles.filterGroupLabel}>Customer</Text>
            <View style={styles.chipWrap}>
              <Chip label="All customers" active={!selectedCustomerId} onPress={() => setSelectedCustomerId('')} />
              {customers.map((c: any) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  active={selectedCustomerId === c.id}
                  onPress={() => setSelectedCustomerId(selectedCustomerId === c.id ? '' : c.id)}
                />
              ))}
            </View>
          </>
        )}
      </FilterSheet>
    </View>
  );
};

/* ---------------- Bottom sheet for advanced filters ---------------- */

const FilterSheet = ({ visible, onClose, onReset, canReset, resultCount, children }: any) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>Filters</Text>
          {canReset && (
            <Pressable onPress={onReset} hitSlop={10}>
              <Text style={styles.sheetReset}>Clear all</Text>
            </Pressable>
          )}
        </View>
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        <Button title={`Show ${resultCount} ${resultCount === 1 ? 'order' : 'orders'}`} onPress={onClose} style={{ marginTop: 12 }} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    ...Shadows.brandGlow,
  },
  newBtnText: { color: Colors.white, fontWeight: '800', fontSize: 14 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },

  listContainer: { padding: Spacing.screen, paddingBottom: 32, flexGrow: 1 },

  monthHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 12 },
  monthHeaderLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  monthTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  nowPill: { backgroundColor: Colors.primaryLight, borderRadius: Radii.pill, paddingHorizontal: 7, paddingVertical: 2 },
  nowPillText: { fontSize: 9.5, fontWeight: '800', color: Colors.primary, letterSpacing: 0.6 },
  monthMeta: { fontSize: 12.5, fontWeight: '700', color: Colors.textSecondary },

  orderCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: 16,
    marginBottom: 14,
    ...Shadows.small,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  customerName: { fontSize: 16, fontWeight: '700', color: Colors.text, letterSpacing: -0.2 },
  orderMeta: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },

  detailBlock: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: 8,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { flex: 1, fontSize: 13, color: Colors.textSecondary },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  priceValue: { fontSize: 19, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  payTrack: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceSubtle, marginTop: 8, overflow: 'hidden', maxWidth: 180 },
  payFill: { height: '100%', borderRadius: 2 },
  payCaption: { fontSize: 11.5, fontWeight: '600', color: Colors.textSecondary, marginTop: 5 },
  cardActions: { flexDirection: 'row', gap: 8 },
  cardActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    ...Shadows.large,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  sheetReset: { fontSize: 14, fontWeight: '700', color: Colors.primary },
  filterGroupLabel: { fontSize: 14, fontWeight: '700', color: Colors.text, marginTop: 18, marginBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  yearRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  yearNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
  },
  yearNavText: { fontSize: 15, fontWeight: '800', color: Colors.text, minWidth: 44, textAlign: 'center' },
});

export default OrdersScreen;
