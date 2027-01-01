import React, { useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, RefreshControl, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, Download, FileDown, Receipt, SlidersHorizontal } from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '../theme/colors';
import { useToast } from '../components/Toast';
import { useGetBillsQuery } from '../services/adminApi';
import { shareOrderPdf } from '../utils/pdfSharing';
import { Bill } from '../types';
import {
  Avatar,
  Button,
  Card,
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
  formatShortDate,
} from '../components/ui';
import { BottomSheet } from '../components/orders/BottomSheet';
import { shareBillsReport, BillsReportRow } from '../components/bills/billsReport';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type PaymentFilter = 'ALL' | 'UNPAID' | 'PAID';
const PAYMENT_FILTERS: { key: PaymentFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'UNPAID', label: 'Due' },
  { key: 'PAID', label: 'Paid' },
];

const num = (v: any) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** The backend stores bill status as pending | partial | paid. */
const billStatus = (b: any) => String(b?.status || '').toUpperCase();
const isPaid = (b: any) => billStatus(b) === 'PAID';
/** "pending" on a bill means nothing has been paid yet — show it as Unpaid. */
const billBadgeStatus = (b: any) => (['PENDING', 'UNPAID', ''].includes(billStatus(b)) ? 'UNPAID' : billStatus(b));

const billTotal = (b: any) => num(b?.totalAmount ?? b?.order?.totalAmount);
const billPaid = (b: any) => num(b?.paidAmount);
const billDue = (b: any) =>
  b?.remainingAmount != null ? Math.max(0, num(b.remainingAmount)) : b?.dueAmount != null ? Math.max(0, num(b.dueAmount)) : Math.max(0, billTotal(b) - billPaid(b));

const parseBillDate = (raw: unknown): Date | null => {
  if (!raw) return null;
  const s = String(raw).trim();
  const literal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
  if (literal) return new Date(Number(literal[1]), Number(literal[2]) - 1, Number(literal[3]));
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

const lastPaymentDate = (b: any) => {
  const history = Array.isArray(b?.paymentHistory) ? b.paymentHistory : [];
  const dates = history
    .filter((p: any) => num(p?.amount) > 0 && p?.date)
    .map((p: any) => new Date(p.date).getTime())
    .filter((t: number) => !isNaN(t));
  return dates.length ? new Date(Math.max(...dates)) : null;
};

const BillsScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const [isFiltersVisible, setIsFiltersVisible] = useState(false);
  const [filter, setFilter] = useState<PaymentFilter>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [searchQuery, setSearchQuery] = useState('');
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const {
    data: bills = [],
    isLoading,
    error,
    refetch,
  } = useGetBillsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  const periodLabel = selectedMonth === 0 ? `All of ${selectedYear}` : `${FULL_MONTHS[selectedMonth - 1]} ${selectedYear}`;

  // Period + search narrow the list; exclude cancelled orders' bills so totals reflect real receivables.
  const periodBills = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return (Array.isArray(bills) ? bills : []).filter((bill: Bill) => {
      if (String(bill.order?.status || '').toLowerCase() === 'cancelled') return false;
      const billDate = parseBillDate(bill.order?.eventDate || bill.createdAt);
      if (selectedMonth !== 0 || selectedYear !== 0) {
        if (!billDate) return false;
        const matchesMonth = selectedMonth === 0 || billDate.getMonth() + 1 === selectedMonth;
        const matchesYear = selectedYear === 0 || billDate.getFullYear() === selectedYear;
        if (!matchesMonth || !matchesYear) return false;
      }
      if (!query) return true;
      const customerName = bill.order?.customer?.name?.toLowerCase() || '';
      const phone = bill.order?.customer?.phone || '';
      const eventName = (bill.order?.eventName || '').toLowerCase();
      return (
        customerName.includes(query) ||
        phone.includes(query) ||
        eventName.includes(query) ||
        String(bill.id || '').toLowerCase().includes(query) ||
        String(bill.orderId || '').toLowerCase().includes(query)
      );
    });
  }, [bills, selectedMonth, selectedYear, searchQuery]);

  const filteredBills = useMemo(
    () =>
      periodBills.filter((bill) => {
        if (filter === 'PAID') return isPaid(bill);
        if (filter === 'UNPAID') return !isPaid(bill);
        return true;
      }),
    [periodBills, filter]
  );

  const counts = useMemo(() => {
    const paid = periodBills.filter(isPaid).length;
    return { ALL: periodBills.length, PAID: paid, UNPAID: periodBills.length - paid } as Record<PaymentFilter, number>;
  }, [periodBills]);

  // Keep the summary card anchored to the selected period, and sum per-bill dues so
  // an overpayment on one bill never masks another bill's unpaid balance.
  const financialStats = useMemo(() => {
    const total = periodBills.reduce((acc, b) => acc + billTotal(b), 0);
    const paid = periodBills.reduce((acc, b) => acc + billPaid(b), 0);
    const due = periodBills.reduce((acc, b) => acc + billDue(b), 0);
    return { total, paid, due };
  }, [periodBills]);

  const collectedPct = financialStats.total > 0 ? Math.min(1, financialStats.paid / financialStats.total) : 0;
  const sheetFilterCount = (selectedMonth !== currentMonth ? 1 : 0) + (selectedYear !== currentYear ? 1 : 0);
  const hasAnyFilter = sheetFilterCount > 0 || filter !== 'ALL' || searchQuery.length > 0;

  const resetFilters = () => {
    setFilter('ALL');
    setSelectedMonth(currentMonth);
    setSelectedYear(currentYear);
    setSearchQuery('');
  };

  const openOrder = (bill: Bill) => {
    if (bill.order) {
      // OrderDetail is registered in the Bills stack too, so Back returns to Bills
      navigation.navigate('OrderDetail', { order: bill.order });
    } else {
      showToast('Order details not available', 'error');
    }
  };

  const shareBillPdf = async (bill: Bill) => {
    if (!bill.order) {
      showToast('Order details not available', 'error');
      return;
    }
    if (sharingId) return;
    setSharingId(bill.id);
    try {
      await shareOrderPdf(bill.order, 'bill', false, bill);
    } finally {
      setSharingId(null);
    }
  };

  const exportStatement = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const rows: BillsReportRow[] = filteredBills.map((b: any) => {
        const badge = billBadgeStatus(b);
        const statusLabel =
          badge === 'UNPAID'
            ? 'Unpaid'
            : badge === 'PAID'
            ? 'Paid'
            : badge === 'PARTIAL'
            ? 'Partial'
            : badge.charAt(0) + badge.slice(1).toLowerCase();
        return {
          id: b.id,
          customer: b.order?.customer?.name || 'Walk-in customer',
          phone: b.order?.customer?.phone,
          eventDate: b.order?.eventDate || b.createdAt,
          status: statusLabel,
          total: billTotal(b),
          paid: billPaid(b),
          due: billDue(b),
        };
      });
      const exportTotals = {
        total: rows.reduce((acc, r) => acc + r.total, 0),
        paid: rows.reduce((acc, r) => acc + r.paid, 0),
        due: rows.reduce((acc, r) => acc + r.due, 0),
      };
      const label = filter === 'ALL' ? periodLabel : `${periodLabel} · ${filter === 'PAID' ? 'Paid' : 'Due'} only`;
      await shareBillsReport(rows, label, exportTotals);
    } catch (e: any) {
      console.error('Bills export failed', e);
      showToast(e?.message ? `Export failed: ${e.message}` : 'Failed to export', 'error');
    } finally {
      setExporting(false);
    }
  };

  /* ---------------- Render pieces ---------------- */

  const renderBillItem = ({ item }: { item: Bill }) => {
    const total = billTotal(item);
    const paid = billPaid(item);
    const due = billDue(item);
    const pct = total > 0 ? Math.min(1, paid / total) : 0;
    const last = lastPaymentDate(item);
    const name = item.order?.customer?.name || 'Walk-in customer';
    const eventDate = item.order?.eventDate || item.createdAt;
    const isSharing = sharingId === item.id;

    return (
      <Card style={styles.billCard} onPress={() => openOrder(item)}>
        <View style={styles.cardTop}>
          <Avatar name={name} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.customerName} numberOfLines={1}>{name}</Text>
            <Text style={styles.billMeta} numberOfLines={1}>
              #{item.id.slice(-6).toUpperCase()} · {formatShortDate(eventDate)}
              {item.order?.eventName ? ` · ${item.order.eventName}` : ''}
            </Text>
          </View>
          <StatusBadge status={billBadgeStatus(item)} />
        </View>

        <View style={styles.moneyBlock}>
          <View style={styles.moneyRow}>
            <Text style={styles.totalValue} numberOfLines={1}>{formatINR(total)}</Text>
            {due > 0 && (
              <Text style={styles.dueValue} numberOfLines={1}>{formatINR(due)} due</Text>
            )}
          </View>
          <View style={styles.track}>
            <View style={[styles.trackFill, { width: `${pct * 100}%`, backgroundColor: due > 0 ? Colors.warning : Colors.success }]} />
          </View>
          <Text style={styles.trackCaption}>
            {total === 0 ? 'No amount billed' : due > 0 ? `${formatINRCompact(paid)} paid of ${formatINRCompact(total)}` : 'Fully paid'}
          </Text>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.footerInfo}>
            <Clock size={13} color={Colors.textTertiary} />
            <Text style={styles.footerText} numberOfLines={1}>
              {last ? `Last payment ${formatShortDate(last)}` : 'Awaiting payment'}
            </Text>
          </View>
          <Pressable
            onPress={() => shareBillPdf(item)}
            disabled={!!sharingId}
            hitSlop={6}
            style={({ pressed }) => [styles.pdfBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="Share bill PDF"
          >
            {isSharing ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Download size={15} color={Colors.primary} strokeWidth={2.4} />
                <Text style={styles.pdfBtnText}>PDF</Text>
              </>
            )}
          </Pressable>
        </View>
      </Card>
    );
  };

  const summary = (
    <Card style={styles.summaryCard}>
      <Text style={styles.overline} numberOfLines={1}>
        Invoiced · {periodLabel}
      </Text>
      <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>{formatINR(financialStats.total)}</Text>
      <View style={[styles.track, { height: 8, borderRadius: 4, marginTop: 12 }]}>
        <View style={[styles.trackFill, { width: `${collectedPct * 100}%`, backgroundColor: Colors.success }]} />
      </View>
      <Text style={styles.trackCaption}>
        {financialStats.total > 0 ? `${Math.round(collectedPct * 100)}% collected` : 'Nothing invoiced in this period'}
      </Text>
      <View style={styles.splitRow}>
        <PressableScale style={styles.splitCell} onPress={() => setFilter(filter === 'PAID' ? 'ALL' : 'PAID')} scaleTo={0.96} accessibilityLabel="Show paid bills">
          <Text style={styles.splitLabel}>Collected</Text>
          <Text style={[styles.splitValue, { color: Colors.success }]} numberOfLines={1} adjustsFontSizeToFit>{formatINR(financialStats.paid)}</Text>
        </PressableScale>
        <View style={styles.splitDivider} />
        <PressableScale style={styles.splitCell} onPress={() => setFilter(filter === 'UNPAID' ? 'ALL' : 'UNPAID')} scaleTo={0.96} accessibilityLabel="Show bills with a balance due">
          <Text style={styles.splitLabel}>Outstanding</Text>
          <Text style={[styles.splitValue, { color: Colors.error }]} numberOfLines={1} adjustsFontSizeToFit>{formatINR(financialStats.due)}</Text>
        </PressableScale>
      </View>
    </Card>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Bills"
        subtitle={`${periodLabel} · ${filteredBills.length} ${filteredBills.length === 1 ? 'bill' : 'bills'}`}
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        right={
          exporting ? (
            <View style={styles.headerSpinner}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : (
            <IconButton icon={FileDown} onPress={exportStatement} accessibilityLabel="Download statement PDF" />
          )
        }
      >
        <View style={styles.searchRow}>
          <SearchBar
            style={{ flex: 1 }}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search name, phone or bill no."
          />
          <IconButton
            icon={SlidersHorizontal}
            onPress={() => setIsFiltersVisible(true)}
            active={sheetFilterCount > 0}
            badge={sheetFilterCount}
            accessibilityLabel="Choose period"
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={{ marginHorizontal: -Spacing.screen }}
        >
          {PAYMENT_FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} count={counts[f.key]} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>
      </ScreenHeader>

      {isLoading ? (
        <View style={styles.listContainer}>
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </View>
      ) : error && bills.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load bills"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <FlatList
          data={filteredBills}
          renderItem={renderBillItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={summary}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={Receipt}
              title="No bills found"
              message={hasAnyFilter ? `Nothing matches in ${periodLabel}. Try another period or clear the search.` : 'Bills are created when an order is confirmed.'}
              actionLabel={hasAnyFilter ? 'Reset filters' : undefined}
              onAction={hasAnyFilter ? resetFilters : undefined}
            />
          }
        />
      )}

      <BottomSheet
        visible={isFiltersVisible}
        onClose={() => setIsFiltersVisible(false)}
        title="Period"
        subtitle="Bills are grouped by event date"
        headerAction={
          sheetFilterCount > 0 ? (
            <Pressable
              onPress={() => {
                setSelectedMonth(currentMonth);
                setSelectedYear(currentYear);
              }}
              hitSlop={10}
            >
              <Text style={styles.sheetReset}>This month</Text>
            </Pressable>
          ) : undefined
        }
        footer={
          <View style={{ gap: 10, marginTop: 12 }}>
            <Button
              title="Download statement"
              icon={FileDown}
              variant="secondary"
              loading={exporting}
              onPress={exportStatement}
            />
            <Button
              title={`Show ${filteredBills.length} ${filteredBills.length === 1 ? 'bill' : 'bills'}`}
              onPress={() => setIsFiltersVisible(false)}
            />
          </View>
        }
      >
        <Text style={styles.filterGroupLabel}>Year</Text>
        <View style={styles.yearRow}>
          <Pressable onPress={() => setSelectedYear((y) => y - 1)} style={styles.yearNavBtn} hitSlop={6} accessibilityLabel="Previous year">
            <ChevronLeft size={18} color={Colors.text} />
          </Pressable>
          <Text style={styles.yearNavText}>{selectedYear}</Text>
          <Pressable onPress={() => setSelectedYear((y) => y + 1)} style={styles.yearNavBtn} hitSlop={6} accessibilityLabel="Next year">
            <ChevronRight size={18} color={Colors.text} />
          </Pressable>
        </View>

        <Text style={styles.filterGroupLabel}>Month</Text>
        <View style={styles.chipWrap}>
          <Chip label="All months" active={selectedMonth === 0} onPress={() => setSelectedMonth(0)} />
          {MONTHS.map((m, idx) => (
            <Chip key={m} label={m} active={selectedMonth === idx + 1} onPress={() => setSelectedMonth(idx + 1)} />
          ))}
        </View>
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  headerSpinner: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },

  listContainer: { padding: Spacing.screen, paddingBottom: 32, flexGrow: 1 },

  overline: { ...Typography.overline, color: Colors.textSecondary },
  summaryCard: { marginBottom: 16 },
  summaryValue: { ...Typography.display, color: Colors.text, marginTop: 4 },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    backgroundColor: Colors.background,
    borderRadius: Radii.lg,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  splitCell: { flex: 1, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, minHeight: 44, borderRadius: Radii.md },
  splitLabel: { ...Typography.overline, fontSize: 10.5, color: Colors.textSecondary },
  splitValue: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, marginTop: 4 },
  splitDivider: { width: 1, height: 32, backgroundColor: Colors.border },

  billCard: { marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  customerName: { fontSize: 16, fontWeight: '700', color: Colors.text, letterSpacing: -0.2 },
  billMeta: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },

  moneyBlock: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  moneyRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  totalValue: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4, flexShrink: 1 },
  dueValue: { fontSize: 13, fontWeight: '700', color: Colors.error },
  track: { height: 5, borderRadius: 3, backgroundColor: Colors.surfaceSubtle, marginTop: 8, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 3 },
  trackCaption: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: 6 },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  footerInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  footerText: { flex: 1, fontSize: 12, color: Colors.textTertiary, fontWeight: '500' },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 76,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryLight,
  },
  pdfBtnText: { fontSize: 13, fontWeight: '700', color: Colors.primary },

  sheetReset: { fontSize: 14, fontWeight: '700', color: Colors.primary },
  filterGroupLabel: { fontSize: 14, fontWeight: '700', color: Colors.text, marginTop: 14, marginBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  yearRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  yearNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
  },
  yearNavText: { fontSize: 16, fontWeight: '800', color: Colors.text, minWidth: 48, textAlign: 'center' },
});

export default BillsScreen;
