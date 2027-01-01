import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Linking, RefreshControl, ActivityIndicator, Pressable } from 'react-native';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  FileText,
  History,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Share2,
  StickyNote,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
  Wallet,
  XCircle,
} from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '../theme/colors';

import { useGetOrderByIdQuery, useUpdateOrderStatusMutation, useDeleteOrderMutation } from '../services/orderApi';
import { useGetExpensesQuery } from '../services/adminApi';
import HallExpenseSheet from '../components/hallExpense/HallExpenseSheet';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { useToast } from '../components/Toast';
import { shareOrderPdf } from '../utils/pdfSharing';
import { getStallItemNames } from '../utils/stall-boards-html';
import { StallBoardsPreview } from '../components/orders/StallBoardsPreview';
import {
  Avatar,
  Button,
  Card,
  ConfirmSheet,
  EmptyState,
  IconButton,
  ScreenHeader,
  SkeletonCard,
  StatusBadge,
  StatusStepper,
  formatINR,
  formatINRCompact,
  formatShortDate,
  getStatusMeta,
} from '../components/ui';
import { BottomSheet, SheetOption, afterSheetClose } from '../components/orders/BottomSheet';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const num = (v: any) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const shortId = (id?: string) => String(id || '').slice(-6).toUpperCase();

const formatLongDate = (value?: string | Date | null) => {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const formatDateTime = (value?: string | Date | null) => {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
};

const MENU_TYPE_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  'hi-tea': 'Hi-Tea',
  snacks: 'Snacks',
  tiffin: 'Tiffin',
  dinner: 'Dinner',
  saree: 'Saree / Extra',
  session: 'Session',
};

const titleCase = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const sessionLabel = (menuType?: string) => {
  const key = String(menuType || '').toLowerCase();
  return MENU_TYPE_LABELS[key] || (key ? titleCase(key) : 'Menu');
};

const STATUS_OPTIONS: { value: string; icon: any; caption: string; billCaption?: string }[] = [
  { value: 'quotation', icon: FileText, caption: 'Estimate shared with the customer', billCaption: 'Removes the bill and its payment record' },
  { value: 'pending', icon: Clock, caption: 'Booking confirmed, not started yet' },
  { value: 'in_progress', icon: ChefHat, caption: 'Being prepared or served' },
  { value: 'completed', icon: CheckCircle2, caption: 'Event done — marks the bill as fully paid' },
  { value: 'cancelled', icon: XCircle, caption: 'Order called off', billCaption: 'Removes the bill and its payment record' },
];

const normalizeStatus = (s?: string) => String(s || '').toLowerCase().trim().replace(/\s+/g, '_');

type MenuGroup = {
  key: string;
  title: string;
  subtitle?: string;
  meta?: string;
  amount?: number;
  kind: 'session' | 'stall' | 'other';
  items: any[];
  itemPrices?: Record<string, number>;
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

const OrderDetailScreen = ({ route, navigation }: any) => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const canManageExpenses = hasPermission(user?.role, Permissions.MANAGE_EXPENSES);
  const canEditOrder = hasPermission(user?.role, Permissions.MANAGE_ORDERS);
  // Supervisors: read-only order details, no prices / payments / expenses / PDFs
  const canSeeMoney = hasPermission(user?.role, Permissions.VIEW_FINANCIALS);
  const canLogHallExpense = hasPermission(user?.role, Permissions.LOG_HALL_EXPENSE);
  const [hallSheetOpen, setHallSheetOpen] = useState(false);

  const initialOrder = route.params?.order;
  const orderId: string | undefined = initialOrder?.id ?? route.params?.orderId;

  const {
    data: fetchedOrder,
    isLoading,
    isError,
    refetch,
  } = useGetOrderByIdQuery(orderId as string, { skip: !orderId });
  const order: any = fetchedOrder ?? initialOrder;

  const { data: allExpenses = [], refetch: refetchExpenses } = useGetExpensesQuery(undefined, { skip: !canSeeMoney });

  const [updateStatus, { isLoading: isUpdating }] = useUpdateOrderStatusMutation();
  const [deleteOrder, { isLoading: isDeleting }] = useDeleteOrderMutation();

  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  /* ---------------- Derived data ---------------- */

  // Expenses linked directly to this order, plus this order's share of any bulk (multi-event) expense.
  const eventExpenses = useMemo(() => {
    if (!order?.id) return [];
    const byId = new Map<string, any>();
    const source = [...(Array.isArray(allExpenses) ? allExpenses : []), ...(Array.isArray(order.expenses) ? order.expenses : [])];
    source.forEach((e: any, idx: number) => {
      const key = e?.id || `idx-${idx}`;
      if (byId.has(key)) return;
      if (e.orderId === order.id || e.order?.id === order.id) {
        byId.set(key, { ...e, _amount: num(e.amount) });
      } else if (e.isBulkExpense && Array.isArray(e.bulkAllocations)) {
        const share = e.bulkAllocations.find((a: any) => a?.orderId === order.id);
        if (share) byId.set(key, { ...e, _amount: num(share.amount), _shared: true });
      }
    });
    return Array.from(byId.values());
  }, [allExpenses, order?.id, order?.expenses]);

  const totalEventExpenses = useMemo(
    () => eventExpenses.reduce((sum: number, e: any) => sum + e._amount, 0),
    [eventExpenses]
  );

  const total = num(order?.totalAmount);
  const paid = num(order?.advancePaid);
  const balance = order?.remainingAmount != null ? Math.max(0, num(order.remainingAmount)) : Math.max(0, total - paid);
  const paidPct = total > 0 ? Math.min(1, paid / total) : 0;
  const estimatedProfit = total - totalEventExpenses;
  const isQuotation = normalizeStatus(order?.status) === 'quotation';
  const hasBill = !!order?.bill;

  const menuGroups = useMemo<MenuGroup[]>(() => {
    if (!order) return [];
    const items: any[] = Array.isArray(order.items) ? order.items : [];
    const used = new Set<any>();
    const groups: MenuGroup[] = [];

    const sessions =
      order.mealTypeAmounts && typeof order.mealTypeAmounts === 'object' ? Object.entries(order.mealTypeAmounts as Record<string, any>) : [];
    sessions
      .sort(([, a], [, b]) => `${a?.date || ''} ${a?.time || ''}`.localeCompare(`${b?.date || ''} ${b?.time || ''}`))
      .forEach(([id, s]) => {
        const type = String(s?.menuType || '').toLowerCase();
        const sessionItems = items.filter((i) => {
          if (used.has(i)) return false;
          const mt = String(i.mealType || '');
          return mt === id || (!!type && mt.toLowerCase() === type);
        });
        sessionItems.forEach((i) => used.add(i));
        const plates = num(s?.numberOfPlates) || num(s?.numberOfMembers);
        const when = [formatLongDate(s?.date), s?.time].filter(Boolean).join(' · ');
        const meta =
          s?.pricingMethod === 'plate-based' && plates > 0 && num(s?.platePrice) > 0
            ? `${plates} plates × ${formatINR(s.platePrice)}`
            : num(s?.numberOfMembers) > 0
            ? `${num(s.numberOfMembers)} guests`
            : undefined;
        groups.push({
          key: id,
          kind: 'session',
          title: sessionLabel(s?.menuType),
          subtitle: when || undefined,
          meta: [meta, s?.venue].filter(Boolean).join(' · ') || undefined,
          amount: num(s?.amount),
          items: sessionItems,
          itemPrices: s?.itemPrices,
        });
      });

    const stalls: any[] = Array.isArray(order.stalls) ? order.stalls : [];
    stalls.forEach((st, idx) => {
      const stallItems = items.filter((i) => !used.has(i) && st?.id && i.mealType === st.id);
      stallItems.forEach((i) => used.add(i));
      const plates = num(st?.numberOfPlates);
      groups.push({
        key: st?.id || `stall-${idx}`,
        kind: 'stall',
        title: st?.category ? `${titleCase(String(st.category))} stall` : 'Stall',
        subtitle: [formatLongDate(st?.date), st?.time].filter(Boolean).join(' · ') || undefined,
        meta:
          st?.pricingMethod === 'plate-based' && plates > 0 && num(st?.platePrice) > 0
            ? `${plates} plates × ${formatINR(st.platePrice)}`
            : st?.description || undefined,
        amount: num(st?.cost) || num(st?.manualAmount),
        items: stallItems,
      });
    });

    const leftovers = items.filter((i) => !used.has(i));
    if (leftovers.length > 0) {
      groups.push({ key: 'other', kind: 'other', title: groups.length ? 'Other items' : 'Menu items', items: leftovers });
    }
    return groups;
  }, [order]);

  const itemCount = Array.isArray(order?.items) ? order.items.length : 0;

  const breakdown = useMemo(() => {
    if (!order) return [];
    const food = menuGroups.filter((g) => g.kind === 'session').reduce((s, g) => s + (g.amount || 0), 0);
    const stalls = menuGroups.filter((g) => g.kind === 'stall').reduce((s, g) => s + (g.amount || 0), 0);
    const rows: { label: string; value: number; negative?: boolean }[] = [
      { label: 'Food & sessions', value: food },
      { label: 'Stalls', value: stalls },
      { label: 'Transport', value: num(order.transportCost) },
      { label: 'Service', value: num(order.serviceCost) },
      { label: 'Water bottles', value: num(order.waterBottlesCost) },
      { label: 'Discount', value: num(order.discount), negative: true },
    ];
    return rows.filter((r) => r.value > 0);
  }, [order, menuGroups]);

  const payments = useMemo(() => {
    const history = order?.bill?.paymentHistory;
    if (!Array.isArray(history)) return [];
    return history
      .filter((p: any) => num(p?.amount) > 0)
      .sort((a: any, b: any) => new Date(b?.date || 0).getTime() - new Date(a?.date || 0).getTime());
  }, [order?.bill?.paymentHistory]);

  /* ---------------- Actions ---------------- */

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Home');
  }, [navigation]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([orderId ? refetch() : Promise.resolve(), refetchExpenses()]);
    } finally {
      setRefreshing(false);
    }
  }, [orderId, refetch, refetchExpenses]);

  const runShare = useCallback(
    (type: 'bill' | 'menu') => {
      setShareSheetOpen(false);
      afterSheetClose(async () => {
        setSharing(true);
        try {
          await shareOrderPdf(order, type, isQuotation);
        } finally {
          setSharing(false);
        }
      });
    },
    [order, isQuotation]
  );

  const [boardsPreviewOpen, setBoardsPreviewOpen] = useState(false);
  const stallItemCount = useMemo(() => getStallItemNames(order).length, [order]);

  const handleDeletePress = useCallback(() => {
    setDeleteOpen(true);
  }, []);

  const confirmDelete = useCallback(async () => {
    try {
      await deleteOrder(order.id).unwrap();
      setDeleteOpen(false);
      showToast('Order deleted successfully', 'success');
      goBack();
    } catch (err) {
      setDeleteOpen(false);
      showToast('Failed to delete order', 'error');
    }
  }, [order, deleteOrder, goBack, showToast]);

  const handleDuplicate = useCallback(() => {
    const cloned = {
      ...order,
      id: undefined,
      status: 'pending',
      advancePaid: 0,
      remainingAmount: order.totalAmount,
      eventName: order.eventName ? `${order.eventName} (Copy)` : undefined,
    };
    navigation.navigate('NewOrder', { duplicateFrom: cloned });
  }, [order, navigation]);

  const handleStatusChange = useCallback(
    async (newStatus: string) => {
      try {
        await updateStatus({ id: order.id, status: newStatus }).unwrap();
        showToast(`Status updated to ${getStatusMeta(newStatus).label}`, 'success');
      } catch (error: any) {
        console.error(error);
        showToast(error?.data?.error || error?.data?.details || 'Failed to update order status', 'error');
      }
    },
    [order?.id, updateStatus, showToast]
  );

  const pickStatus = useCallback(
    (value: string) => {
      setStatusSheetOpen(false);
      const needsConfirm = value === 'cancelled' || (value === 'quotation' && hasBill);
      if (!needsConfirm) {
        handleStatusChange(value);
        return;
      }
      afterSheetClose(() => {
        Alert.alert(
          value === 'cancelled' ? 'Cancel this order?' : 'Move back to quotation?',
          hasBill ? 'The bill and its payment record for this order will be removed.' : 'You can change the status again later.',
          [
            { text: 'Keep as is', style: 'cancel' },
            { text: value === 'cancelled' ? 'Cancel order' : 'Move to quotation', style: 'destructive', onPress: () => handleStatusChange(value) },
          ]
        );
      });
    },
    [handleStatusChange, hasBill]
  );

  const callCustomer = useCallback(() => {
    const phone = String(order?.customer?.phone || '').replace(/[^\d+]/g, '');
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => showToast('Could not open the dialer', 'error'));
  }, [order?.customer?.phone, showToast]);

  /* ---------------- Loading / error ---------------- */

  if (!order) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Order" onBack={goBack} />
        {isLoading ? (
          <View style={styles.content}>
            {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
          </View>
        ) : (
          <EmptyState
            icon={AlertTriangle}
            title={isError ? "Couldn't load this order" : 'Order not found'}
            message={isError ? 'Check your connection and try again.' : 'It may have been deleted.'}
            actionLabel={orderId ? 'Retry' : 'Go back'}
            onAction={orderId ? () => refetch() : goBack}
          />
        )}
      </View>
    );
  }

  const currentStatus = normalizeStatus(order.status);
  const statusMeta = getStatusMeta(order.status);
  const customerName = order.customer?.name || 'Walk-in customer';
  const phone = order.customer?.phone;
  const venue = [order.venue, order.venueAddress, order.city].filter(Boolean).join(', ') || order.address;
  const eventDate = formatLongDate(order.eventDate);
  const orderTypeLabel = String(order.orderType || 'EVENT').toUpperCase() === 'LUNCH_PACK' ? 'Lunch pack' : 'Event catering';
  const notes = [
    order.specialRequests && { label: 'Customer requests', text: order.specialRequests },
    order.internalNote && { label: 'Internal note', text: order.internalNote },
  ].filter(Boolean) as { label: string; text: string }[];

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={`#${shortId(order.id)}`}
        subtitle={order.createdAt ? `Order · placed ${formatShortDate(order.createdAt)}` : 'Order details'}
        onBack={goBack}
        right={
          <View style={styles.headerActions}>
            {canSeeMoney && (sharing ? (
              <View style={styles.headerSpinner}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : (
              <IconButton icon={Share2} onPress={() => setShareSheetOpen(true)} accessibilityLabel="Share PDF" />
            ))}
            {canEditOrder && (
              <IconButton icon={Copy} onPress={handleDuplicate} accessibilityLabel="Duplicate order" />
            )}
            {canEditOrder && (
              <IconButton icon={Trash2} color={Colors.error} onPress={handleDeletePress} accessibilityLabel="Delete order" />
            )}
          </View>
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        {/* ---------- Summary ---------- */}
        <Card style={styles.block}>
          <View style={styles.badgeRow}>
            <StatusBadge status={order.status} />
            <View style={styles.typePill}>
              <Text style={styles.typePillText}>{orderTypeLabel}</Text>
            </View>
          </View>
          <Text style={styles.eventTitle}>{order.eventName || customerName}</Text>
          {!!order.eventType && <Text style={styles.eventSub}>{titleCase(String(order.eventType))}</Text>}

          <View style={{ marginTop: 14, marginBottom: 4 }}>
            <StatusStepper status={order.status} />
          </View>

          <View style={styles.factList}>
            <Fact icon={CalendarDays} text={eventDate || 'Event date not set'} muted={!eventDate} extra={order.timeSlot} />
            {!!venue && <Fact icon={MapPin} text={venue} />}
            {num(order.numberOfMembers) > 0 && <Fact icon={Users} text={`${num(order.numberOfMembers)} guests`} />}
            <Fact icon={UtensilsCrossed} text={`${itemCount} ${itemCount === 1 ? 'menu item' : 'menu items'}`} />
          </View>
        </Card>

        {/* ---------- Customer ---------- */}
        <Text style={styles.overline}>Customer</Text>
        <Card style={styles.block}>
          <View style={styles.customerRow}>
            <Avatar name={customerName} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={styles.customerName}>{customerName}</Text>
              {phone ? (
                <Pressable onPress={callCustomer} hitSlop={8} accessibilityRole="link" accessibilityLabel={`Call ${phone}`}>
                  <Text style={styles.phoneLink}>{phone}</Text>
                </Pressable>
              ) : (
                <Text style={styles.customerMeta}>No phone number</Text>
              )}
            </View>
            {!!phone && <IconButton icon={Phone} color={Colors.success} onPress={callCustomer} accessibilityLabel="Call customer" />}
          </View>
          {(!!order.customer?.email || !!order.customer?.address) && (
            <View style={styles.customerExtra}>
              {!!order.customer?.email && <Fact icon={Mail} text={order.customer.email} />}
              {!!order.customer?.address && <Fact icon={MapPin} text={order.customer.address} />}
            </View>
          )}
        </Card>

        {canSeeMoney && (
        <>
        {/* ---------- Payment ---------- */}
        <Text style={styles.overline}>Payment</Text>
        <Card style={styles.block}>
          <View style={styles.payHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardOverline}>{isQuotation ? 'Quoted total' : 'Order total'}</Text>
              <Text style={styles.bigMoney} numberOfLines={1} adjustsFontSizeToFit>{formatINR(total)}</Text>
            </View>
            {hasBill && <StatusBadge status={normalizeStatus(order.bill.status) === 'pending' ? 'UNPAID' : order.bill.status} />}
          </View>

          {!isQuotation && (
            <>
              <View style={styles.track}>
                <View style={[styles.trackFill, { width: `${paidPct * 100}%`, backgroundColor: balance > 0 ? Colors.warning : Colors.success }]} />
              </View>
              <Text style={styles.trackCaption}>
                {total === 0 ? 'Not billed yet' : balance > 0 ? `${Math.round(paidPct * 100)}% collected` : 'Fully paid'}
              </Text>

              <View style={styles.splitRow}>
                <View style={styles.splitCell}>
                  <Text style={styles.splitLabel}>Paid</Text>
                  <Text style={[styles.splitValue, { color: Colors.success }]} numberOfLines={1} adjustsFontSizeToFit>{formatINR(paid)}</Text>
                </View>
                <View style={styles.splitDivider} />
                <View style={styles.splitCell}>
                  <Text style={styles.splitLabel}>Balance due</Text>
                  <Text style={[styles.splitValue, { color: balance > 0 ? Colors.error : Colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit>
                    {formatINR(balance)}
                  </Text>
                </View>
              </View>
            </>
          )}

          {breakdown.length > 0 && (
            <View style={styles.breakdown}>
              {breakdown.map((r) => (
                <View key={r.label} style={styles.lineRow}>
                  <Text style={styles.lineLabel}>{r.label}</Text>
                  <Text style={[styles.lineValue, r.negative && { color: Colors.success }]}>
                    {r.negative ? '− ' : ''}{formatINR(r.value)}
                  </Text>
                </View>
              ))}
              <View style={[styles.lineRow, styles.lineTotal]}>
                <Text style={styles.lineTotalLabel}>Total</Text>
                <Text style={styles.lineTotalValue}>{formatINR(total)}</Text>
              </View>
            </View>
          )}

          {payments.length > 0 && (
            <View style={styles.payments}>
              <View style={styles.subHeadRow}>
                <History size={14} color={Colors.textSecondary} />
                <Text style={styles.subHead}>Payments received</Text>
              </View>
              {payments.map((p: any, idx: number) => (
                <View key={p.id || idx} style={styles.lineRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lineLabelStrong}>{formatDateTime(p.date) || 'Date unknown'}</Text>
                    {!!(p.method || p.source) && (
                      <Text style={styles.lineCaption}>{[p.method && titleCase(String(p.method)), p.source && titleCase(String(p.source))].filter(Boolean).join(' · ')}</Text>
                    )}
                  </View>
                  <Text style={[styles.lineValue, { color: Colors.success }]}>+{formatINR(p.amount)}</Text>
                </View>
              ))}
            </View>
          )}
        </Card>
        </>
        )}

        {/* ---------- Menu ---------- */}
        <View style={styles.overlineRow}>
          <Text style={[styles.overline, { marginTop: 0, marginBottom: 0, flex: 1 }]}>Menu</Text>
          <Pressable
            onPress={() =>
              stallItemCount > 0
                ? setBoardsPreviewOpen(true)
                : showToast('No menu items on this order yet.', 'error')
            }
            hitSlop={10}
            style={styles.linkBtn}
            accessibilityRole="button"
            accessibilityLabel="View menu boards"
          >
            <Store size={15} color={Colors.primary} strokeWidth={2.4} />
            <Text style={styles.linkBtnText}>View menu boards</Text>
          </Pressable>
        </View>
        <Card style={styles.block}>
          {menuGroups.length === 0 ? (
            <Text style={styles.emptyLine}>No menu items on this order.</Text>
          ) : (
            menuGroups.map((g, gi) => (
              <View key={g.key} style={[gi > 0 && styles.groupDivider]}>
                <View style={styles.groupHead}>
                  <View style={[styles.groupIcon, g.kind === 'stall' && { backgroundColor: Colors.accentLight }]}>
                    {g.kind === 'stall' ? (
                      <Store size={16} color={Colors.secondary} strokeWidth={2.2} />
                    ) : (
                      <UtensilsCrossed size={16} color={Colors.primary} strokeWidth={2.2} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupTitle}>{g.title}</Text>
                    {!!g.subtitle && <Text style={styles.groupSub}>{g.subtitle}</Text>}
                    {!!g.meta && <Text style={styles.groupSub}>{g.meta}</Text>}
                  </View>
                  {canSeeMoney && !!g.amount && g.amount > 0 && <Text style={styles.groupAmount}>{formatINR(g.amount)}</Text>}
                </View>
                {g.items.length === 0 ? (
                  <Text style={styles.emptyLine}>No dishes selected</Text>
                ) : (
                  <View style={styles.itemList}>
                    {g.items.map((item: any, idx: number) => {
                      const qty = num(item.quantity);
                      const itemPrice = num(g.itemPrices?.[item.menuItemId]) || num(item.price);
                      return (
                        <View key={item.id || `${g.key}-${idx}`} style={styles.itemRow}>
                          <View style={styles.itemDot} />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.itemName}>
                              {item.menuItem?.name || item.name || 'Item'}
                              {qty > 1 ? <Text style={styles.itemQty}>{`  ×${qty}`}</Text> : null}
                            </Text>
                            {!!item.customization && <Text style={styles.itemNote}>{item.customization}</Text>}
                          </View>
                          {canSeeMoney && itemPrice > 0 && <Text style={styles.itemPrice}>{formatINR(itemPrice * (qty || 1))}</Text>}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            ))
          )}
        </Card>

        {/* ---------- Notes ---------- */}
        {notes.length > 0 && (
          <>
            <Text style={styles.overline}>Notes</Text>
            <Card style={styles.block}>
              {notes.map((n, idx) => (
                <View key={n.label} style={[styles.noteRow, idx > 0 && styles.groupDivider]}>
                  <StickyNote size={16} color={Colors.secondary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardOverline}>{n.label}</Text>
                    <Text style={styles.noteText}>{n.text}</Text>
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}

        {canSeeMoney && (
        <>
        {/* ---------- Expenses & profit ---------- */}
        <View style={styles.overlineRow}>
          <Text style={[styles.overline, { marginTop: 0, marginBottom: 0, flex: 1 }]}>Event expenses</Text>
          {canManageExpenses && (
            <Pressable
              onPress={() =>
                navigation.navigate('MoreStack', {
                  screen: 'Expenses',
                  params: { initialOrderId: order.id, openAddModal: true },
                })
              }
              hitSlop={10}
              style={styles.linkBtn}
              accessibilityRole="button"
              accessibilityLabel="Log expense"
            >
              <Plus size={15} color={Colors.primary} strokeWidth={2.6} />
              <Text style={styles.linkBtnText}>Log expense</Text>
            </Pressable>
          )}
          {canLogHallExpense && (
            <Pressable
              onPress={() => setHallSheetOpen(true)}
              hitSlop={10}
              style={styles.linkBtn}
              accessibilityRole="button"
              accessibilityLabel="Log hall expense"
            >
              <Plus size={15} color={Colors.primary} strokeWidth={2.6} />
              <Text style={styles.linkBtnText}>Hall expense</Text>
            </Pressable>
          )}
        </View>
        <Card style={styles.block}>
          <View style={styles.splitRow}>
            <View style={styles.splitCell}>
              <Text style={styles.splitLabel}>Spent</Text>
              <Text style={[styles.splitValue, { color: Colors.error }]} numberOfLines={1} adjustsFontSizeToFit>{formatINR(totalEventExpenses)}</Text>
            </View>
            <View style={styles.splitDivider} />
            <View style={styles.splitCell}>
              <Text style={styles.splitLabel}>Est. profit</Text>
              <Text style={[styles.splitValue, { color: estimatedProfit >= 0 ? Colors.success : Colors.error }]} numberOfLines={1} adjustsFontSizeToFit>
                {estimatedProfit < 0 ? '−' : ''}{formatINR(Math.abs(estimatedProfit))}
              </Text>
            </View>
          </View>
          {total > 0 && totalEventExpenses > 0 && (
            <Text style={[styles.trackCaption, { textAlign: 'center' }]}>
              {`Expenses are ${Math.round((totalEventExpenses / total) * 100)}% of the order value`}
            </Text>
          )}

          {eventExpenses.length > 0 ? (
            <View style={styles.breakdown}>
              {eventExpenses.map((exp: any, idx: number) => (
                <View key={exp.id || idx} style={styles.lineRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.expenseCat}>
                      {titleCase(String(exp.category || 'Expense'))}
                      {exp._shared ? <Text style={styles.sharedTag}>  · Shared</Text> : null}
                    </Text>
                    <Text style={styles.lineCaption} numberOfLines={2}>{exp.recipient || exp.description || 'General payment'}</Text>
                  </View>
                  <Text style={styles.lineValue}>{formatINR(exp._amount)}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyExpenses}>
              <Wallet size={18} color={Colors.textTertiary} />
              <Text style={[styles.emptyLine, { marginTop: 0, flexShrink: 1 }]}>No expenses recorded for this event yet.</Text>
            </View>
          )}
        </Card>
        </>
        )}
      </ScrollView>

      {/* ---------- Sticky action bar (not for read-only roles) ---------- */}
      {canEditOrder && (
      <View style={styles.actionBar}>
        {canEditOrder && (
          <Button
            title="Edit"
            icon={Pencil}
            variant="secondary"
            onPress={() => navigation.navigate('NewOrder', { orderToEdit: order })}
            disabled={isDeleting}
            style={{ flex: 1 }}
          />
        )}
        <Button
          title="Update status"
          icon={RefreshCw}
          onPress={() => setStatusSheetOpen(true)}
          loading={isUpdating}
          disabled={isDeleting}
          style={{ flex: 1.5 }}
        />
      </View>
      )}

      {/* ---------- Hall (on-site) purchase for this event ---------- */}
      {canLogHallExpense && (
        <HallExpenseSheet
          visible={hallSheetOpen}
          onClose={() => setHallSheetOpen(false)}
          initialOrderId={order.id}
          onSaved={() => refetchExpenses()}
        />
      )}

      <ConfirmSheet
        visible={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
        loading={isDeleting}
        title="Delete order"
        message={`Delete Order #${shortId(order.id)}? Its bill and payment record will also be permanently removed.`}
        confirmLabel="Delete order"
        destructive
      />

      {/* ---------- Status sheet ---------- */}
      <BottomSheet
        visible={statusSheetOpen}
        onClose={() => setStatusSheetOpen(false)}
        title="Update status"
        subtitle={`Currently ${statusMeta.label.toLowerCase()}`}
      >
        {STATUS_OPTIONS.map((opt) => {
          const meta = getStatusMeta(opt.value);
          const isCurrent = currentStatus === opt.value || (opt.value === 'completed' && currentStatus === 'delivered');
          return (
            <SheetOption
              key={opt.value}
              icon={opt.icon}
              tint={meta.color}
              bg={meta.bg}
              title={opt.value === 'cancelled' ? 'Cancel order' : meta.label}
              caption={hasBill && opt.billCaption ? opt.billCaption : opt.caption}
              destructive={opt.value === 'cancelled'}
              disabled={isCurrent}
              onPress={() => pickStatus(opt.value)}
              trailing={isCurrent ? <Check size={20} color={Colors.primary} strokeWidth={2.6} /> : undefined}
            />
          );
        })}
      </BottomSheet>

      {/* ---------- Share sheet ---------- */}
      <BottomSheet visible={shareSheetOpen} onClose={() => setShareSheetOpen(false)} title="Share PDF" subtitle="Generate a document and send it from any app">
        <SheetOption
          icon={Receipt}
          title={isQuotation ? 'Quotation PDF' : 'Bill PDF'}
          caption={isQuotation ? 'Quoted amounts for the customer' : `Amounts, payments and balance · ${formatINRCompact(total)}`}
          onPress={() => runShare('bill')}
        />
        <SheetOption
          icon={UtensilsCrossed}
          tint={Colors.secondary}
          bg={Colors.accentLight}
          title="Menu details PDF"
          caption="Sessions and dishes, without prices"
          onPress={() => runShare('menu')}
        />
        {stallItemCount > 0 && (
          <SheetOption
            icon={Store}
            tint={Colors.secondary}
            bg={Colors.accentLight}
            title="Menu boards"
            caption={`${stallItemCount} board${stallItemCount === 1 ? '' : 's'} · 16 × 6.5 cm, English names`}
            onPress={() => {
              setShareSheetOpen(false);
              afterSheetClose(() => setBoardsPreviewOpen(true));
            }}
          />
        )}
      </BottomSheet>
      <StallBoardsPreview
        visible={boardsPreviewOpen}
        order={order}
        onClose={() => setBoardsPreviewOpen(false)}
      />
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Sub-components                                                     */
/* ------------------------------------------------------------------ */

const Fact = ({ icon: Icon, text, extra, muted }: { icon: any; text: string; extra?: string; muted?: boolean }) => (
  <View style={styles.fact}>
    <Icon size={16} color={Colors.textTertiary} strokeWidth={2} />
    <Text style={[styles.factText, muted && { color: Colors.textTertiary }]}>
      {text}
      {extra ? <Text style={styles.factExtra}>{`  ·  ${extra}`}</Text> : null}
    </Text>
  </View>
);

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.screen, paddingBottom: 32 },
  block: { marginBottom: 4 },

  headerActions: { flexDirection: 'row', gap: 8 },
  headerSpinner: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },

  overline: { ...Typography.overline, color: Colors.textSecondary, marginTop: 20, marginBottom: 8, marginLeft: 4 },
  overlineRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 20, marginBottom: 8, marginLeft: 4, minHeight: 24 },
  cardOverline: { ...Typography.overline, color: Colors.textTertiary },

  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  typePill: { backgroundColor: Colors.surfaceSubtle, borderRadius: Radii.pill, paddingHorizontal: 9, paddingVertical: 4 },
  typePillText: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary },
  eventTitle: { ...Typography.h2, fontSize: 21, color: Colors.text, marginTop: 12 },
  eventSub: { ...Typography.body, color: Colors.textSecondary, marginTop: 2 },
  factList: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.borderLight, gap: 10 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  factText: { flex: 1, fontSize: 14, fontWeight: '500', color: Colors.text, lineHeight: 19 },
  factExtra: { color: Colors.textSecondary, fontWeight: '600' },

  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  customerName: { ...Typography.h3, color: Colors.text },
  customerMeta: { ...Typography.caption, color: Colors.textTertiary, marginTop: 3 },
  phoneLink: { fontSize: 14, fontWeight: '700', color: Colors.primary, marginTop: 3 },
  customerExtra: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.borderLight, gap: 10 },

  payHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  bigMoney: { ...Typography.display, color: Colors.text, marginTop: 4 },
  track: { height: 8, borderRadius: 4, backgroundColor: Colors.surfaceSubtle, marginTop: 14, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 4 },
  trackCaption: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: 6 },

  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    backgroundColor: Colors.background,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  splitCell: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  splitLabel: { ...Typography.overline, fontSize: 10.5, color: Colors.textSecondary },
  splitValue: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4, marginTop: 4 },
  splitDivider: { width: 1, height: 32, backgroundColor: Colors.border },

  breakdown: { marginTop: 14, paddingTop: 6, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  lineLabel: { flex: 1, fontSize: 14, color: Colors.textSecondary, fontWeight: '500' },
  lineLabelStrong: { fontSize: 14, color: Colors.text, fontWeight: '600' },
  lineCaption: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  lineValue: { fontSize: 14, fontWeight: '700', color: Colors.text },
  lineTotal: { borderTopWidth: 1, borderTopColor: Colors.borderLight, marginTop: 4, paddingTop: 12 },
  lineTotalLabel: { flex: 1, fontSize: 15, fontWeight: '800', color: Colors.text },
  lineTotalValue: { fontSize: 16, fontWeight: '800', color: Colors.primary },

  payments: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  subHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  subHead: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary },

  groupDivider: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  groupHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  groupIcon: { width: 34, height: 34, borderRadius: Radii.md, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  groupTitle: { ...Typography.h3, color: Colors.text },
  groupSub: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  groupAmount: { fontSize: 15, fontWeight: '800', color: Colors.text },
  itemList: { marginTop: 10, marginLeft: 46, gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primarySoft, marginTop: 7 },
  itemName: { fontSize: 14, fontWeight: '600', color: Colors.text, lineHeight: 20 },
  itemQty: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary },
  itemNote: { fontSize: 12, color: Colors.textSecondary, marginTop: 1, fontStyle: 'italic' },
  itemPrice: { fontSize: 13, fontWeight: '700', color: Colors.text },

  noteRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  noteText: { fontSize: 14, color: Colors.text, marginTop: 4, lineHeight: 20 },

  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 10, borderRadius: Radii.pill, backgroundColor: Colors.primaryLight },
  linkBtnText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  expenseCat: { fontSize: 14, fontWeight: '700', color: Colors.text },
  sharedTag: { fontSize: 12, fontWeight: '600', color: Colors.info },
  emptyExpenses: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14 },
  emptyLine: { fontSize: 13, color: Colors.textTertiary, marginTop: 8 },

  actionBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: Spacing.screen,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: Colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
});

export default OrderDetailScreen;
