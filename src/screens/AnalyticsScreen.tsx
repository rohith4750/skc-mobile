import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  ClipboardList,
  HandCoins,
  IndianRupee,
  Minus,
  PiggyBank,
  Receipt,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react-native';
import { Colors, Gradients, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import {
  Card,
  Chip,
  EmptyState,
  PressableScale,
  ScreenHeader,
  Skeleton,
  SkeletonCard,
  formatINR,
  formatINRCompact,
} from '../components/ui';
import { AreaLineChart, ChartCard, ColumnChart, HBarChart, SERIES } from '../components/charts';
import { useAnalyticsData } from '../services/analyticsApi';
import {
  PeriodKey,
  Summary,
  buildPeriod,
  computeExpenseBreakdown,
  computeSummary,
  computeTopCustomers,
  computeTrend,
  dataBounds,
  formatDay,
  formatPct,
  formatSignedINR,
  formatSignedINRCompact,
  granularity,
  makeBuckets,
  pctChange,
} from '../utils/analyticsMath';

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'month', label: 'This month' },
  { key: 'quarter', label: 'Last 3 months' },
  { key: 'year', label: 'This year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom' },
];

const UNIT: Record<string, [string, string]> = {
  week: ['week', 'weeks'],
  month: ['month', 'months'],
  quarter: ['quarter', 'quarters'],
  year: ['year', 'years'],
};

const AnalyticsScreen = ({ navigation }: any) => {
  const [periodKey, setPeriodKey] = useState<PeriodKey>('month');
  const [customFrom, setCustomFrom] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() - 1, 1);
  });
  const [customTo, setCustomTo] = useState<Date>(() => new Date());
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);

  const { orders, expenses, isLoading, isFetching, isError, refetch } = useAnalyticsData();
  const hasData = !!orders && !!expenses;

  const bounds = useMemo(() => dataBounds(orders || [], expenses || []), [orders, expenses]);
  const period = useMemo(
    () => buildPeriod(periodKey, { customFrom, customTo, dataStart: bounds.start, dataEnd: bounds.end }),
    [periodKey, customFrom, customTo, bounds]
  );

  const derived = useMemo(() => {
    if (!orders || !expenses) return null;
    const summary = computeSummary(orders, expenses, period.start, period.end);
    const previous = period.previous ? computeSummary(orders, expenses, period.previous.start, period.previous.end) : null;
    const buckets = makeBuckets(period.start, period.end);
    const trend = computeTrend(orders, expenses, buckets);
    const breakdown = computeExpenseBreakdown(expenses, period.start, period.end);
    const customers = computeTopCustomers(orders, period.start, period.end);
    return { summary, previous, buckets, trend, breakdown, customers, unit: UNIT[granularity(period.start, period.end)] };
  }, [orders, expenses, period]);

  const rangeText = `${formatDay(period.start, period.start.getFullYear() !== period.end.getFullYear())} – ${formatDay(period.end, true)}`;

  const openFinancials = () =>
    navigation.navigate('OrderFinancials', {
      from: period.start.toISOString(),
      to: period.end.toISOString(),
      label: period.key === 'custom' ? rangeText : period.label,
    });

  /* ---------------- render helpers ---------------- */

  const header = (
    <ScreenHeader title="Analytics" subtitle={`${period.label === rangeText ? '' : `${period.label} · `}${rangeText}`} onBack={() => navigation.goBack()}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={{ marginHorizontal: -Spacing.screen }}
      >
        {PERIODS.map((p) => (
          <Chip
            key={p.key}
            label={p.label}
            icon={p.key === 'custom' ? CalendarRange : undefined}
            active={periodKey === p.key}
            onPress={() => setPeriodKey(p.key)}
          />
        ))}
      </ScrollView>
      {periodKey === 'custom' && (
        <View style={styles.rangeRow}>
          <DateButton label="From" date={customFrom} onPress={() => setPicker('from')} />
          <DateButton label="To" date={customTo} onPress={() => setPicker('to')} />
        </View>
      )}
    </ScreenHeader>
  );

  const picking = picker && (
    <DateTimePicker
      value={picker === 'from' ? customFrom : customTo}
      mode="date"
      display={Platform.OS === 'ios' ? 'inline' : 'default'}
      maximumDate={picker === 'from' ? customTo : undefined}
      minimumDate={picker === 'to' ? customFrom : undefined}
      onChange={(event: any, date?: Date) => {
        const target = picker;
        setPicker(null);
        if (!date || event?.type === 'dismissed') return;
        if (target === 'from') setCustomFrom(date);
        else setCustomTo(date);
      }}
    />
  );

  if (isLoading && !hasData) {
    return (
      <View style={styles.container}>
        {header}
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Skeleton height={176} radius={Radii.xl} style={{ marginBottom: 12 }} />
          <View style={styles.tileGrid}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <View key={i} style={[styles.tile, { gap: 10 }]}>
                <Skeleton width={34} height={34} radius={10} />
                <Skeleton width="70%" height={20} />
                <Skeleton width="50%" height={11} />
              </View>
            ))}
          </View>
          <View style={{ height: 14 }} />
          <SkeletonCard />
          <SkeletonCard />
        </ScrollView>
      </View>
    );
  }

  if (!derived) {
    return (
      <View style={styles.container}>
        {header}
        <EmptyState
          icon={AlertTriangle}
          title={isError ? "Couldn't load analytics" : 'No data yet'}
          message={isError ? 'Check your connection and try again.' : 'Orders, bills and expenses will show up here.'}
          actionLabel="Retry"
          onAction={refetch}
        />
      </View>
    );
  }

  const { summary: s, previous: prev, trend, breakdown, customers, unit } = derived;
  const prevLabel = period.previous?.label;
  const isEmpty = s.billed === 0 && s.expenses === 0 && s.events === 0 && trend.every((t) => t.received === 0);

  return (
    <View style={styles.container}>
      {header}
      {picking}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={Colors.primary} colors={[Colors.primary]} />
        }
      >
        {isError && (
          <Pressable onPress={refetch} style={styles.staleBanner} accessibilityRole="button">
            <AlertTriangle size={15} color={Colors.warning} />
            <Text style={styles.staleText}>Showing saved data — couldn't refresh. Tap to retry.</Text>
          </Pressable>
        )}

        {isEmpty ? (
          <Card>
            <EmptyState
              icon={BarChart3}
              title="No activity in this period"
              message="There are no events, bills or expenses between these dates."
              actionLabel={periodKey === 'all' ? 'Refresh' : 'Show all time'}
              onAction={periodKey === 'all' ? refetch : () => setPeriodKey('all')}
            />
          </Card>
        ) : (
          <>
            <ProfitHero s={s} prev={prev} prevLabel={prevLabel} />

            <View style={styles.tileGrid}>
              <KpiTile icon={IndianRupee} tint={Colors.info} bg={Colors.infoLight} label="Revenue (billed)"
                value={s.billed} delta={prev ? pctChange(s.billed, prev.billed) : null} prevLabel={prevLabel} />
              <KpiTile icon={HandCoins} tint={Colors.success} bg={Colors.successLight} label="Collected"
                value={s.collected} delta={prev ? pctChange(s.collected, prev.collected) : null} prevLabel={prevLabel} />
              <KpiTile icon={Wallet} tint={Colors.warning} bg={Colors.warningLight} label="Outstanding"
                value={s.outstanding} delta={prev ? pctChange(s.outstanding, prev.outstanding) : null} prevLabel={prevLabel} upIsGood={false} />
              <KpiTile icon={Receipt} tint={Colors.error} bg={Colors.errorLight} label="Expenses"
                value={s.expenses} delta={prev ? pctChange(s.expenses, prev.expenses) : null} prevLabel={prevLabel} upIsGood={false} />
              <KpiTile icon={CalendarDays} tint={Colors.primary} bg={Colors.primaryLight} label="Events"
                value={s.events} count delta={prev ? pctChange(s.events, prev.events) : null} prevLabel={prevLabel} />
              <KpiTile icon={ClipboardList} tint={Colors.purple} bg={Colors.purpleLight} label="Avg order value"
                value={s.avgOrderValue} delta={prev ? pctChange(s.avgOrderValue, prev.avgOrderValue) : null} prevLabel={prevLabel} />
            </View>

            <Card onPress={openFinancials} style={styles.linkCard}>
              <View style={styles.linkRow}>
                <LinearGradient colors={Gradients.brand} style={styles.linkIcon}>
                  <PiggyBank size={20} color={Colors.white} strokeWidth={2.2} />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.linkTitle}>Profit by event</Text>
                  <Text style={styles.linkSub} numberOfLines={2}>Revenue, costs and margin for every event in this period</Text>
                </View>
                <ChevronRight size={20} color={Colors.textTertiary} />
              </View>
            </Card>

            <ChartCard
              title="Revenue vs expenses"
              icon={BarChart3}
              takeaway={revenueTakeaway(trend, unit)}
              table={{
                columns: ['Period', 'Revenue', 'Expenses', 'Profit'],
                rows: trend.map((t) => ({
                  label: t.longLabel,
                  values: [formatINR(t.revenue), formatINR(t.expenses), formatSignedINR(t.revenue - t.expenses)],
                })),
              }}
            >
              <ColumnChart
                categories={trend}
                series={[
                  { key: 'revenue', name: 'Revenue', color: SERIES.revenue, values: trend.map((t) => t.revenue) },
                  { key: 'expenses', name: 'Expenses', color: SERIES.expense, values: trend.map((t) => t.expenses) },
                ]}
                formatValue={formatINRCompact}
                extraRows={(i) => [{ name: 'Profit', value: formatSignedINRCompact(trend[i].revenue - trend[i].expenses) }]}
                accessibilityLabel={`Revenue versus expenses by ${unit[0]}. ${revenueTakeaway(trend, unit)}`}
              />
            </ChartCard>

            <ChartCard
              title="Cash received"
              icon={HandCoins}
              takeaway={receivedTakeaway(trend)}
              table={{
                columns: ['Period', 'Received'],
                rows: trend.map((t) => ({ label: t.longLabel, values: [formatINR(t.received)] })),
              }}
            >
              <AreaLineChart
                categories={trend}
                values={trend.map((t) => t.received)}
                name="Received"
                color={SERIES.revenue}
                accessibilityLabel={`Cash received by ${unit[0]}. ${receivedTakeaway(trend)}`}
              />
            </ChartCard>

            <ChartCard
              title="Expenses by category"
              icon={Receipt}
              takeaway={
                breakdown.length
                  ? `${breakdown[0].label} is the biggest cost at ${Math.round(breakdown[0].share * 100)}% of ${formatINRCompact(s.expenses)} spent.`
                  : 'No expenses recorded in this period.'
              }
            >
              {breakdown.length ? (
                <HBarChart
                  items={breakdown}
                  color={SERIES.expense}
                  detail={(it) => `${Math.round(it.share * 100)}% of expenses · ${it.count} ${it.count === 1 ? 'entry' : 'entries'}`}
                />
              ) : (
                <Text style={styles.chartEmpty}>Add expenses to see where the money goes.</Text>
              )}
            </ChartCard>

            <ChartCard
              title="Top customers"
              icon={Users}
              takeaway={
                customers.length
                  ? `Top ${customers.length} ${customers.length === 1 ? 'customer accounts' : 'customers account'} for ${Math.round(
                      customers.reduce((a, c) => a + c.share, 0) * 100
                    )}% of order value.`
                  : 'No orders in this period.'
              }
            >
              {customers.length ? (
                <HBarChart
                  items={customers}
                  color={SERIES.revenue}
                  detail={(it) => `${it.count} ${it.count === 1 ? 'event' : 'events'} · ${Math.round(it.share * 100)}% of order value`}
                />
              ) : (
                <Text style={styles.chartEmpty}>Orders booked in this period will rank here.</Text>
              )}
            </ChartCard>
          </>
        )}
      </ScrollView>
    </View>
  );
};

/* ---------------- takeaways ---------------- */

const revenueTakeaway = (trend: { longLabel: string; revenue: number; expenses: number }[], unit: [string, string]) => {
  const active = trend.filter((t) => t.revenue > 0 || t.expenses > 0);
  if (!active.length) return 'No billing or expenses in this period.';
  if (trend.length === 1) {
    const p = trend[0].revenue - trend[0].expenses;
    return p >= 0 ? `Revenue beat expenses by ${formatINRCompact(p)}.` : `Expenses exceeded revenue by ${formatINRCompact(-p)}.`;
  }
  const ahead = active.filter((t) => t.revenue >= t.expenses).length;
  const best = active.reduce((b, t) => (t.revenue - t.expenses > b.revenue - b.expenses ? t : b), active[0]);
  const bestProfit = best.revenue - best.expenses;
  return `Revenue beat expenses in ${ahead} of ${active.length} active ${active.length === 1 ? unit[0] : unit[1]}${
    bestProfit > 0 ? `; best was ${best.longLabel} (${formatINRCompact(bestProfit)} profit).` : '.'
  }`;
};

const receivedTakeaway = (trend: { longLabel: string; received: number }[]) => {
  const total = trend.reduce((a, t) => a + t.received, 0);
  if (total <= 0) return 'No payments were recorded in this period.';
  const peak = trend.reduce((b, t) => (t.received > b.received ? t : b), trend[0]);
  return `${formatINRCompact(total)} received, by payment date${trend.length > 1 ? `; peak ${peak.longLabel} (${formatINRCompact(peak.received)})` : ''}.`;
};

/* ---------------- sub-components ---------------- */

const DateButton = ({ label, date, onPress }: { label: string; date: Date; onPress: () => void }) => (
  <PressableScale onPress={onPress} style={styles.dateBtn} accessibilityLabel={`${label} date, ${formatDay(date, true)}`}>
    <CalendarDays size={15} color={Colors.primary} strokeWidth={2.2} />
    <View style={{ flex: 1 }}>
      <Text style={styles.dateBtnLabel}>{label}</Text>
      <Text style={styles.dateBtnValue} numberOfLines={1}>{formatDay(date, true)}</Text>
    </View>
  </PressableScale>
);

const DeltaLine = ({ delta, upIsGood = true, prevLabel, light }: { delta: number | null; upIsGood?: boolean; prevLabel?: string; light?: boolean }) => {
  if (!prevLabel) return null;
  if (delta === null || !isFinite(delta)) {
    return (
      <View style={styles.deltaRow}>
        <Minus size={12} color={light ? 'rgba(255,255,255,0.7)' : Colors.textTertiary} strokeWidth={2.4} />
        <Text style={[styles.deltaText, { color: light ? 'rgba(255,255,255,0.75)' : Colors.textTertiary }]} numberOfLines={1}>
          — vs {prevLabel}
        </Text>
      </View>
    );
  }
  const up = delta >= 0;
  const good = up === upIsGood;
  const color = light ? Colors.white : Math.abs(delta) < 0.5 ? Colors.textSecondary : good ? Colors.success : Colors.error;
  const Icon = Math.abs(delta) < 0.5 ? Minus : up ? TrendingUp : TrendingDown;
  return (
    <View style={styles.deltaRow}>
      <Icon size={12} color={color} strokeWidth={2.6} />
      <Text style={[styles.deltaText, { color }]} numberOfLines={1}>
        {Math.abs(delta) >= 999 ? '>999' : Math.abs(delta).toFixed(Math.abs(delta) < 10 ? 1 : 0)}% vs {prevLabel}
      </Text>
    </View>
  );
};

const ProfitHero = ({ s, prev, prevLabel }: { s: Summary; prev: Summary | null; prevLabel?: string }) => {
  const collectedPct = s.billed > 0 ? Math.min(1, s.collected / s.billed) : 0;
  const loss = s.profit < 0;
  return (
    <LinearGradient colors={Gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, Shadows.brandGlow]}>
      <View style={styles.heroDecor} />
      <Text style={styles.heroLabel}>{loss ? 'Net loss' : 'Net profit'} · billed − expenses</Text>
      <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`${loss ? 'Net loss' : 'Net profit'} ${formatSignedINR(s.profit)}`}>
        {formatSignedINR(s.profit)}
      </Text>
      <View style={styles.heroMetaRow}>
        <View style={styles.heroPill}>
          <Text style={styles.heroPillText}>Margin {formatPct(s.margin)}</Text>
        </View>
        {prev && <DeltaLine light delta={pctChange(s.profit, prev.profit)} prevLabel={prevLabel} />}
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${collectedPct * 100}%` }]} />
      </View>
      <Text style={styles.heroCaption}>
        {s.billed > 0 ? `${Math.round(collectedPct * 100)}% of ${formatINRCompact(s.billed)} billed is collected` : 'Nothing billed in this period'}
      </Text>
      <Text style={styles.heroFoot}>Cash basis (collected − paid expenses): {formatSignedINR(s.cashProfit)}</Text>
    </LinearGradient>
  );
};

const KpiTile = ({
  icon: Icon,
  tint,
  bg,
  label,
  value,
  count,
  delta,
  prevLabel,
  upIsGood = true,
}: {
  icon: any;
  tint: string;
  bg: string;
  label: string;
  value: number;
  count?: boolean;
  delta: number | null;
  prevLabel?: string;
  upIsGood?: boolean;
}) => (
  <View style={styles.tile} accessible accessibilityLabel={`${label}: ${count ? value : formatINR(value)}`}>
    <View style={[styles.tileIcon, { backgroundColor: bg }]}>
      <Icon size={17} color={tint} strokeWidth={2.4} />
    </View>
    <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
      {count ? String(value) : formatINRCompact(value)}
    </Text>
    <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
    <DeltaLine delta={delta} upIsGood={upIsGood} prevLabel={prevLabel} />
  </View>
);

/* ---------------- styles ---------------- */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.screen, paddingBottom: 40 },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },

  rangeRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  dateBtnLabel: { fontSize: 10.5, fontWeight: '700', color: Colors.textTertiary, textTransform: 'uppercase', letterSpacing: 0.5 },
  dateBtnValue: { fontSize: 13.5, fontWeight: '700', color: Colors.text },

  staleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.warningLight,
    marginBottom: 12,
  },
  staleText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: Colors.text },

  hero: { borderRadius: Radii.xl, padding: 18, marginBottom: 12, overflow: 'hidden' },
  heroDecor: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.06)',
    top: -60,
    right: -50,
  },
  heroLabel: { fontSize: 12.5, fontWeight: '600', color: 'rgba(255,255,255,0.78)' },
  heroValue: { ...Typography.display, fontSize: 34, color: Colors.white, marginTop: 2 },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  heroPill: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: Radii.pill, paddingHorizontal: 10, paddingVertical: 4 },
  heroPillText: { fontSize: 12, fontWeight: '800', color: Colors.white },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', marginTop: 16, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: Colors.secondaryLight },
  heroCaption: { marginTop: 6, fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  heroFoot: { marginTop: 8, fontSize: 11.5, fontWeight: '500', color: 'rgba(255,255,255,0.7)' },

  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.small,
  },
  tileIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileValue: { fontSize: 21, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  tileLabel: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: 2 },

  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  deltaText: { fontSize: 11.5, fontWeight: '700', flexShrink: 1 },

  linkCard: { marginTop: 14, marginBottom: 14, paddingVertical: 14 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  linkIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { ...Typography.h3, color: Colors.text },
  linkSub: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },

  chartEmpty: { ...Typography.body, color: Colors.textTertiary, paddingVertical: 12 },
});

export default AnalyticsScreen;
