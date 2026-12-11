import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, SectionList, RefreshControl, Alert, Pressable } from 'react-native';
import { CalendarDays, EllipsisVertical, Plus, ReceiptIndianRupee, WifiOff, X } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import {
  Button,
  Card,
  EmptyState,
  IconButton,
  ScreenHeader,
  Skeleton,
  SkeletonCard,
  StatusBadge,
  formatINR,
  formatINRCompact,
} from '../components/ui';
import { Segmented } from '../components/expenses/FormControls';
import { useToast } from '../components/Toast';
import { useDeleteExpenseMutation, useGetExpensesQuery } from '../services/adminApi';
import { useGetOrdersQuery } from '../services/orderApi';
import { HallExpenseSheet } from '../components/hallExpense/HallExpenseSheet';
import {
  HALL_PERIODS,
  HallPeriod,
  dayLabel,
  formatClock,
  getExpenseTime,
  getHallItemMeta,
  getHallItemName,
  getOrderTitle,
  isHallExpense,
  isInHallPeriod,
  nearestOrderDateKey,
} from '../components/hallExpense/hallExpenseUtils';
import { toDateKey } from '../components/events/eventUtils';
import { getExpenseId, getExpenseOrderId, getPaidAmount } from '../components/expenses/expenseMeta';

const BOTTOM_PADDING = 112;

type Group = {
  key: string;
  orderId?: string;
  title: string;
  dateLabel: string;
  total: number;
  latest: number;
  data: any[];
};

const statusOf = (e: any) => {
  const amount = Number(e?.amount) || 0;
  const paid = getPaidAmount(e);
  return e?.paymentStatus || (paid >= amount ? 'paid' : paid > 0 ? 'partial' : 'pending');
};

const HallExpensesScreen = ({ navigation, route }: any) => {
  const routeOrderId: string | undefined = route?.params?.orderId;
  const { showToast } = useToast();
  const { data: expenses = [], isLoading, isFetching, isError, refetch } = useGetExpensesQuery();
  const { data: orders = [] } = useGetOrdersQuery();
  const [deleteExpense] = useDeleteExpenseMutation();

  const [period, setPeriod] = useState<HallPeriod>(routeOrderId ? 'all' : 'today');
  const [scopedOrderId, setScopedOrderId] = useState<string | undefined>(routeOrderId);
  const [sheetOpen, setSheetOpen] = useState(false);

  const orderById = useMemo(() => {
    const map: Record<string, any> = {};
    (orders as any[]).forEach((o) => {
      if (o?.id) map[o.id] = o;
    });
    return map;
  }, [orders]);

  const scopedOrder = scopedOrderId ? orderById[scopedOrderId] : undefined;

  const filtered = useMemo(
    () =>
      (expenses as any[]).filter(
        (e) =>
          isHallExpense(e) &&
          isInHallPeriod(e, period) &&
          (!scopedOrderId || getExpenseOrderId(e) === scopedOrderId)
      ),
    [expenses, period, scopedOrderId]
  );

  const { groups, total, pending, topItems } = useMemo(() => {
    const byOrder = new Map<string, Group>();
    const items = new Map<string, { name: string; total: number; events: Set<string> }>();
    let sum = 0;
    let due = 0;

    filtered.forEach((e) => {
      const amount = Number(e.amount) || 0;
      sum += amount;
      due += Math.max(0, amount - getPaidAmount(e));
      const oid = getExpenseOrderId(e);
      const key = oid || 'none';
      const time = getExpenseTime(e);
      let g = byOrder.get(key);
      if (!g) {
        const order = (oid && orderById[oid]) || e.order;
        const dateKey = order ? nearestOrderDateKey(order, time ? toDateKey(time) : undefined) : null;
        g = {
          key,
          orderId: oid,
          title: order ? getOrderTitle(order) : 'No event linked',
          dateLabel: order ? dayLabel(dateKey) : '',
          total: 0,
          latest: 0,
          data: [],
        };
        byOrder.set(key, g);
      }
      g.total += amount;
      g.latest = Math.max(g.latest, time?.getTime() || 0);
      g.data.push(e);

      const name = getHallItemName(e);
      const itemKey = name.toLowerCase();
      const entry = items.get(itemKey) || { name, total: 0, events: new Set<string>() };
      entry.total += amount;
      entry.events.add(key);
      items.set(itemKey, entry);
    });

    const list = Array.from(byOrder.values())
      .map((g) => ({
        ...g,
        data: [...g.data].sort((a, b) => (getExpenseTime(b)?.getTime() || 0) - (getExpenseTime(a)?.getTime() || 0)),
      }))
      .sort((a, b) => b.latest - a.latest);

    const top = Array.from(items.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 3);

    return { groups: list, total: sum, pending: due, topItems: top };
  }, [filtered, orderById]);

  const confirmDelete = (e: any) => {
    const id = getExpenseId(e);
    if (!id) return;
    Alert.alert('Delete hall expense?', `${getHallItemName(e)} · ${formatINR(e.amount)}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExpense(id).unwrap();
            showToast('Hall expense deleted', 'success');
          } catch {
            showToast('Could not delete. Try again.', 'error');
          }
        },
      },
    ]);
  };

  const periodLabel = HALL_PERIODS.find((p) => p.id === period)?.label || '';

  /* ---------------- Pieces ---------------- */

  const summary = (
    <Card style={styles.summary}>
      <Text style={styles.summaryLabel}>
        {scopedOrder ? getOrderTitle(scopedOrder) : 'Hall expenses'} · {periodLabel}
      </Text>
      <Text style={styles.summaryTotal}>{formatINR(total)}</Text>
      <Text style={styles.summaryMeta}>
        {filtered.length} {filtered.length === 1 ? 'item' : 'items'} · {groups.length}{' '}
        {groups.length === 1 ? 'event' : 'events'}
        {pending > 0 ? ` · ${formatINRCompact(pending)} to pay` : ''}
      </Text>
      {!!topItems.length && (
        <View style={styles.topList}>
          {topItems.map((t) => {
            const meta = getHallItemMeta(t.name);
            const Icon = meta.icon;
            return (
              <View key={t.name} style={styles.topRow}>
                <View style={[styles.topIcon, { backgroundColor: meta.bg }]}>
                  <Icon size={14} color={meta.color} strokeWidth={2.2} />
                </View>
                <Text style={styles.topText} numberOfLines={1}>
                  <Text style={styles.topName}>{t.name} </Text>
                  {formatINR(t.total)}
                  {t.events.size > 1 ? ` across ${t.events.size} events` : ''}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );

  const listHeader = (
    <View>
      {!!scopedOrderId && (
        <Pressable
          onPress={() => setScopedOrderId(undefined)}
          accessibilityRole="button"
          accessibilityLabel="Show all events"
          style={({ pressed }) => [styles.scopePill, pressed && { opacity: 0.7 }]}
        >
          <CalendarDays size={14} color={Colors.primary} strokeWidth={2.2} />
          <Text style={styles.scopeText} numberOfLines={1}>
            {scopedOrder ? getOrderTitle(scopedOrder) : 'One event'}
          </Text>
          <X size={14} color={Colors.primary} strokeWidth={2.6} />
        </Pressable>
      )}
      {summary}
      <Button
        title="Log hall expense"
        icon={Plus}
        onPress={() => setSheetOpen(true)}
        style={{ marginTop: 12, marginBottom: 20 }}
      />
    </View>
  );

  const renderRow = ({ item: e, index, section }: { item: any; index: number; section: Group }) => {
    const meta = getHallItemMeta(getHallItemName(e));
    const Icon = meta.icon;
    const time = formatClock(getExpenseTime(e));
    const qty = String(e.notes || '').trim();
    const vendor = String(e.recipient || '').trim();
    const sub = [qty, time, vendor].filter(Boolean).join(' · ');
    const first = index === 0;
    const last = index === section.data.length - 1;
    return (
      <Pressable
        onLongPress={() => confirmDelete(e)}
        delayLongPress={350}
        style={({ pressed }) => [
          styles.row,
          first && styles.rowFirst,
          last && styles.rowLast,
          !last && styles.rowDivider,
          pressed && { backgroundColor: Colors.surfaceSubtle },
        ]}
      >
        <View style={[styles.rowIcon, { backgroundColor: meta.bg }]}>
          <Icon size={18} color={meta.color} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {getHallItemName(e)}
          </Text>
          {!!sub && (
            <Text style={styles.rowSub} numberOfLines={1}>
              {sub}
            </Text>
          )}
        </View>
        <View style={styles.rowRight}>
          <Text style={styles.rowAmount} numberOfLines={1}>
            {formatINR(e.amount)}
          </Text>
          <StatusBadge status={statusOf(e)} size="sm" />
        </View>
        <Pressable
          onPress={() => confirmDelete(e)}
          hitSlop={4}
          style={styles.moreBtn}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${getHallItemName(e)}`}
        >
          <EllipsisVertical size={18} color={Colors.textTertiary} />
        </Pressable>
      </Pressable>
    );
  };

  const renderSectionHeader = ({ section }: { section: Group }) => (
    <View style={styles.groupHeader}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.groupTitle} numberOfLines={1}>
          {section.title}
        </Text>
        {!!section.dateLabel && <Text style={styles.groupDate}>{section.dateLabel}</Text>}
      </View>
      <Text style={styles.groupTotal}>{formatINR(section.total)}</Text>
    </View>
  );

  /* ---------------- Body ---------------- */

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <View style={styles.listContent}>
        <View style={[styles.skeletonSummary, Shadows.small]}>
          <Skeleton width="45%" height={12} />
          <Skeleton width="55%" height={30} style={{ marginTop: 12 }} />
          <Skeleton width="80%" height={12} style={{ marginTop: 16 }} />
        </View>
        {[0, 1, 2].map((i) => (
          <SkeletonCard key={i} />
        ))}
      </View>
    );
  } else if (isError && !(expenses as any[]).length) {
    body = (
      <EmptyState
        icon={WifiOff}
        title="Couldn't load hall expenses"
        message="Check your connection and try again."
        actionLabel="Retry"
        onAction={() => { refetch(); }}
      />
    );
  } else {
    body = (
      <SectionList
        sections={groups}
        keyExtractor={(e, i) => getExpenseId(e) || String(i)}
        renderItem={renderRow as any}
        renderSectionHeader={renderSectionHeader as any}
        renderSectionFooter={() => <View style={{ height: 16 }} />}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <EmptyState
            icon={ReceiptIndianRupee}
            title={period === 'today' ? 'Nothing logged today' : 'No hall expenses yet'}
            message="Milk, ice, water cans, an auto — log on-the-spot purchases against the event."
          />
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={() => { refetch(); }}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Hall expenses"
        subtitle={`${formatINRCompact(total)} · ${periodLabel}`}
        onBack={() => navigation.goBack()}
        right={<IconButton icon={Plus} onPress={() => setSheetOpen(true)} accessibilityLabel="Log hall expense" />}
      >
        <View style={styles.periodWrap}>
          <Segmented
            options={HALL_PERIODS.map((p) => ({ value: p.id, label: p.label }))}
            value={period}
            onChange={setPeriod}
          />
        </View>
      </ScreenHeader>
      {body}
      <HallExpenseSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        initialOrderId={scopedOrderId}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  periodWrap: { marginTop: 12, marginBottom: -14 },
  listContent: { padding: Spacing.screen, paddingBottom: BOTTOM_PADDING, flexGrow: 1 },

  scopePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryLight,
    marginBottom: 12,
  },
  scopeText: { ...Typography.bodyBold, color: Colors.primary, flexShrink: 1 },

  summary: { gap: 2 },
  summaryLabel: { ...Typography.overline, color: Colors.textSecondary },
  summaryTotal: { ...Typography.display, color: Colors.text, marginTop: 6 },
  summaryMeta: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  topList: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    gap: 8,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  topText: { ...Typography.body, color: Colors.textSecondary, flex: 1 },
  topName: { ...Typography.bodyBold, color: Colors.text },

  groupHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 8, paddingHorizontal: 4 },
  groupTitle: { ...Typography.h3, color: Colors.text },
  groupDate: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  groupTotal: { ...Typography.h3, color: Colors.primary },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 4,
    backgroundColor: Colors.surface,
  },
  rowFirst: { borderTopLeftRadius: Radii.xl, borderTopRightRadius: Radii.xl },
  rowLast: { borderBottomLeftRadius: Radii.xl, borderBottomRightRadius: Radii.xl },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderLight },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...Typography.bodyBold, fontSize: 15, color: Colors.text },
  rowSub: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 4, maxWidth: 110 },
  rowAmount: { ...Typography.bodyBold, fontSize: 15, color: Colors.text },
  moreBtn: { width: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' },

  skeletonSummary: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: 16,
  },
});

export default HallExpensesScreen;
