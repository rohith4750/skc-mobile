import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, Pressable, ScrollView, LayoutAnimation } from 'react-native';
import {
  AlertTriangle,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  PiggyBank,
  SearchX,
  TrendingDown,
} from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import {
  Chip,
  EmptyState,
  ScreenHeader,
  SearchBar,
  SkeletonCard,
  StatusBadge,
  formatINR,
  formatINRCompact,
} from '../components/ui';
import { HBarChart, SERIES } from '../components/charts';
import { useAnalyticsData } from '../services/analyticsApi';
import {
  EventFinancial,
  computeEventFinancials,
  formatDay,
  formatPct,
  formatSignedINR,
  formatSignedINRCompact,
} from '../utils/analyticsMath';

type SortKey = 'profit' | 'margin' | 'recent';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'profit', label: 'Highest profit' },
  { key: 'margin', label: 'Lowest margin' },
  { key: 'recent', label: 'Most recent' },
];

/** Margin bands drive a status pill (always icon/label + colour, never colour alone). */
const marginMeta = (m: number | null) => {
  if (m === null) return { label: 'No revenue', color: Colors.textSecondary, bg: Colors.surfaceSubtle };
  if (m < 0) return { label: `${m.toFixed(0)}% loss`, color: Colors.error, bg: Colors.errorLight };
  if (m < 15) return { label: `${m.toFixed(0)}% margin`, color: Colors.warning, bg: Colors.warningLight };
  return { label: `${m.toFixed(0)}% margin`, color: Colors.success, bg: Colors.successLight };
};

type Params = { from?: string; to?: string; label?: string } | undefined;

const OrderFinancialsScreen = ({ navigation, route }: any) => {
  const params: Params = route?.params;
  const scopeFrom = params?.from ? new Date(params.from) : null;
  const scopeTo = params?.to ? new Date(params.to) : null;
  const hasScope = !!(scopeFrom && scopeTo && !isNaN(scopeFrom.getTime()) && !isNaN(scopeTo.getTime()));

  const [scoped, setScoped] = useState(hasScope);
  React.useEffect(() => {
    setScoped(hasScope);
  }, [hasScope, params?.from, params?.to]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortKey>('profit');
  const [expanded, setExpanded] = useState<string | null>(null);

  const { orders, expenses, isLoading, isFetching, isError, refetch } = useAnalyticsData();

  const all = useMemo(() => (orders && expenses ? computeEventFinancials(orders, expenses) : null), [orders, expenses]);

  const inScope = useMemo(() => {
    if (!all) return [];
    if (!scoped || !hasScope) return all;
    return all.filter((e) => e.date && e.date >= (scopeFrom as Date) && e.date <= (scopeTo as Date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, scoped, hasScope, params?.from, params?.to]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? inScope.filter((e) =>
          [e.title, e.customerName, e.customerPhone, e.serialNumber != null ? `#${e.serialNumber}` : '', e.id]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : inScope;
    const sorted = [...filtered];
    if (sort === 'profit') sorted.sort((a, b) => b.profit - a.profit);
    if (sort === 'margin')
      sorted.sort((a, b) => {
        if (a.margin === null && b.margin === null) return 0;
        if (a.margin === null) return 1;
        if (b.margin === null) return -1;
        return a.margin - b.margin;
      });
    if (sort === 'recent') sorted.sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));
    return sorted;
  }, [inScope, search, sort]);

  const totals = useMemo(() => {
    const revenue = rows.reduce((a, r) => a + r.revenue, 0);
    const profit = rows.reduce((a, r) => a + r.profit, 0);
    return {
      count: rows.length,
      profit,
      margin: revenue > 0 ? (profit / revenue) * 100 : null,
      losses: rows.filter((r) => r.profit < 0).length,
    };
  }, [rows]);

  const toggle = useCallback((id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((cur) => (cur === id ? null : id));
  }, []);

  const subtitle = all
    ? `${rows.length} ${rows.length === 1 ? 'event' : 'events'}${scoped && hasScope ? ` · ${params?.label || 'selected period'}` : ''}`
    : 'Per-event profitability';

  const header = (
    <ScreenHeader title="Profit by event" subtitle={subtitle} onBack={() => navigation.goBack()}>
      <SearchBar
        style={{ marginTop: 12 }}
        value={search}
        onChangeText={setSearch}
        placeholder="Search event, customer, phone or #no."
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={{ marginHorizontal: -Spacing.screen }}
      >
        {hasScope && (
          <>
            <Chip
              label={params?.label || 'Period'}
              icon={CalendarRange}
              active={scoped}
              onPress={() => setScoped((s) => !s)}
            />
            <View style={styles.chipDivider} />
          </>
        )}
        {SORTS.map((s) => (
          <Chip key={s.key} label={s.label} active={sort === s.key} onPress={() => setSort(s.key)} />
        ))}
      </ScrollView>
    </ScreenHeader>
  );

  if (isLoading && !all) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.list}>
          {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </View>
      </View>
    );
  }

  if (!all) {
    return (
      <View style={styles.container}>
        {header}
        <EmptyState
          icon={AlertTriangle}
          title={isError ? "Couldn't load event financials" : 'No data yet'}
          message={isError ? 'Check your connection and try again.' : 'Orders and expenses will show up here.'}
          actionLabel="Retry"
          onAction={refetch}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {header}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        refreshControl={
          <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={Colors.primary} colors={[Colors.primary]} />
        }
        ListHeaderComponent={
          rows.length > 0 ? (
            <View style={[styles.summary, Shadows.small]}>
              <SummaryCell label="Events" value={String(totals.count)} />
              <View style={styles.summaryDivider} />
              <SummaryCell label="Profit" value={formatSignedINRCompact(totals.profit)} />
              <View style={styles.summaryDivider} />
              <SummaryCell label="Margin" value={formatPct(totals.margin, 0)} />
              <View style={styles.summaryDivider} />
              <SummaryCell label="At a loss" value={String(totals.losses)} alert={totals.losses > 0} />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          search || (scoped && hasScope) ? (
            <EmptyState
              icon={SearchX}
              title="No matching events"
              message={search ? 'Try a different name, phone or order number.' : `No events in ${params?.label || 'this period'}.`}
              actionLabel={search ? 'Clear search' : 'Show all events'}
              onAction={search ? () => setSearch('') : () => setScoped(false)}
            />
          ) : (
            <EmptyState icon={PiggyBank} title="No events yet" message="Book an order to start tracking profit per event." />
          )
        }
        renderItem={({ item }) => <EventRow item={item} expanded={expanded === item.id} onToggle={toggle} />}
      />
    </View>
  );
};

/* ---------------- sub-components ---------------- */

const SummaryCell = ({ label, value, alert }: { label: string; value: string; alert?: boolean }) => (
  <View style={styles.summaryCell}>
    <Text style={[styles.summaryValue, alert && { color: Colors.error }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text style={styles.summaryLabel} numberOfLines={1}>{label}</Text>
  </View>
);

const EventRow = React.memo(({ item, expanded, onToggle }: { item: EventFinancial; expanded: boolean; onToggle: (id: string) => void }) => {
  const meta = marginMeta(item.margin);
  const loss = item.profit < 0;
  const collectedPct = item.revenue > 0 ? Math.min(1, item.collected / item.revenue) : 0;
  const metaLine = [item.customerName, item.date ? formatDay(item.date, true) : 'No date', item.serialNumber != null ? `#${item.serialNumber}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onToggle(item.id)}
        style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${item.title}, profit ${formatSignedINR(item.profit)}, ${meta.label}`}
      >
        <View style={styles.rowTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.rowMeta} numberOfLines={1}>{metaLine}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <View style={styles.profitRow}>
              {loss && <TrendingDown size={14} color={Colors.error} strokeWidth={2.5} />}
              <Text style={[styles.rowProfit, loss && { color: Colors.error }]}>{formatSignedINR(item.profit)}</Text>
            </View>
            <Text style={styles.rowProfitLabel}>{loss ? 'loss' : 'profit'}</Text>
          </View>
        </View>

        <View style={styles.rowBottom}>
          <Text style={styles.rowFigures} numberOfLines={1}>
            <Text style={styles.rowFigureLabel}>Revenue </Text>
            {formatINRCompact(item.revenue)}
            <Text style={styles.rowFigureLabel}>  ·  Costs </Text>
            {formatINRCompact(item.expenses)}
          </Text>
          <View style={[styles.marginPill, { backgroundColor: meta.bg }]}>
            <Text style={[styles.marginPillText, { color: meta.color }]}>{meta.label}</Text>
          </View>
          {expanded ? <ChevronUp size={18} color={Colors.textSecondary} /> : <ChevronDown size={18} color={Colors.textTertiary} />}
        </View>
      </Pressable>

      {expanded && (
        <View style={styles.detail}>
          <View style={styles.detailGrid}>
            <DetailCell label="Revenue" value={formatINR(item.revenue)} />
            <DetailCell label="Collected" value={formatINR(item.collected)} />
            <DetailCell label="Balance due" value={formatINR(item.balance)} alert={item.balance > 0} />
            <DetailCell label="Expenses" value={formatINR(item.expenses)} />
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${collectedPct * 100}%` }]} />
          </View>
          <Text style={styles.detailCaption}>
            {item.revenue > 0 ? `${Math.round(collectedPct * 100)}% collected` : 'Not billed yet'}
            {item.members > 0
              ? `  ·  ${item.members} plates · ${formatSignedINR(item.profit / item.members)} profit / plate`
              : ''}
          </Text>

          <View style={styles.detailHead}>
            <Text style={styles.detailTitle}>Expenses by category</Text>
            <StatusBadge status={item.status} size="sm" />
          </View>
          {item.expenseByCategory.length ? (
            <HBarChart
              items={item.expenseByCategory}
              color={SERIES.expense}
              barHeight={8}
              detail={(c) => `${Math.round(c.share * 100)}% of this event's costs · ${c.count} ${c.count === 1 ? 'entry' : 'entries'}`}
            />
          ) : (
            <Text style={styles.detailEmpty}>No expenses linked to this event yet, so profit equals revenue.</Text>
          )}
        </View>
      )}
    </View>
  );
});

const DetailCell = ({ label, value, alert }: { label: string; value: string; alert?: boolean }) => (
  <View style={styles.detailCell}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={[styles.detailValue, alert && { color: Colors.warning }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
  </View>
);

/* ---------------- styles ---------------- */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  list: { padding: Spacing.screen, paddingBottom: 40, flexGrow: 1 },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12, alignItems: 'center' },
  chipDivider: { width: 1, height: 22, backgroundColor: Colors.border, marginHorizontal: 2 },

  summary: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    paddingVertical: 14,
    paddingHorizontal: 6,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  summaryCell: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  summaryValue: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  summaryLabel: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4 },
  summaryDivider: { width: 1, height: 28, backgroundColor: Colors.borderLight, alignSelf: 'center' },

  row: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.small,
  },
  rowMain: { padding: 14, minHeight: 44 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  rowMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  profitRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowProfit: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  rowProfitLabel: { fontSize: 11, fontWeight: '600', color: Colors.textTertiary, marginTop: 1 },
  rowBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  rowFigures: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.text },
  rowFigureLabel: { fontWeight: '500', color: Colors.textSecondary },
  marginPill: { borderRadius: Radii.pill, paddingHorizontal: 9, paddingVertical: 4 },
  marginPillText: { fontSize: 11, fontWeight: '800' },

  detail: {
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
    paddingTop: 12,
  },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  detailCell: { width: '50%', paddingRight: 8 },
  detailLabel: { ...Typography.caption, color: Colors.textSecondary },
  detailValue: { fontSize: 15, fontWeight: '800', color: Colors.text, marginTop: 1 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: Colors.surfaceSubtle, marginTop: 14, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: Colors.success },
  detailCaption: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: 6 },
  detailHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 2 },
  detailTitle: { fontSize: 13, fontWeight: '800', color: Colors.text },
  detailEmpty: { fontSize: 12.5, color: Colors.textTertiary, paddingVertical: 8 },
});

export default OrderFinancialsScreen;
