import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AlertTriangle,
  Calendar,
  CircleCheck,
  ClipboardList,
  Hourglass,
  Share2,
  Users,
} from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing, Typography, TabularNums } from '../theme/colors';
import {
  Avatar,
  Chip,
  EmptyState,
  PressableScale,
  ScreenHeader,
  SearchBar,
  SkeletonCard,
  formatINR,
  formatINRCompact,
  formatShortDate,
} from '../components/ui';
import { useToast } from '../components/Toast';
import { useConfirmQuotationMutation, useListQuotationsQuery, QuotationOrder } from '../services/salesApi';
import { shareOrderPdf } from '../utils/pdfSharing';
import { Pill, QuickAction, StatTile } from '../components/sales/SalesBits';
import {
  ageInDays,
  daysUntil,
  quotationEventDate,
  quotationGuests,
  quotationSessions,
  relativeDayLabel,
} from '../components/sales/salesUtils';

type Filter = 'all' | 'upcoming' | 'passed' | 'undated';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'passed', label: 'Event passed' },
  { key: 'undated', label: 'No date' },
];

/** Quotations older than this are flagged as ageing (the backend has no validity/expiry field). */
const STALE_AFTER_DAYS = 30;

const bucketOf = (o: QuotationOrder): Exclude<Filter, 'all'> => {
  const d = daysUntil(quotationEventDate(o));
  if (d === null) return 'undated';
  return d < 0 ? 'passed' : 'upcoming';
};

const QuotationsScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const { data: quotations = [], isLoading, isFetching, error, refetch } = useListQuotationsQuery(undefined, {
    refetchOnMountOrArgChange: 30,
  });
  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);
  const [confirmQuotation] = useConfirmQuotationMutation();

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: quotations.length, upcoming: 0, passed: 0, undated: 0 };
    quotations.forEach((o) => (c[bucketOf(o)] += 1));
    return c;
  }, [quotations]);

  const pipeline = useMemo(() => {
    const upcoming = quotations.filter((o) => bucketOf(o) !== 'passed');
    return {
      value: upcoming.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0),
      count: upcoming.length,
      stale: quotations.filter((o) => ageInDays(o.createdAt) > STALE_AFTER_DAYS).length,
    };
  }, [quotations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quotations.filter((o) => {
      if (filter !== 'all' && bucketOf(o) !== filter) return false;
      if (!q) return true;
      return (
        (o.customer?.name || '').toLowerCase().includes(q) ||
        (o.customer?.phone || '').includes(q) ||
        (o.eventName || '').toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        String(o.serialNumber || '').includes(q)
      );
    });
  }, [quotations, filter, search]);

  const hasFilter = filter !== 'all' || !!search.trim();

  const openQuotation = useCallback(
    (order: QuotationOrder) => navigation.navigate('OrderDetail', { order }),
    [navigation],
  );

  const share = useCallback((order: QuotationOrder) => {
    const run = async (type: 'bill' | 'menu') => {
      setSharingId(order.id);
      try {
        await shareOrderPdf(order, type, true);
      } finally {
        setSharingId(null);
      }
    };
    Alert.alert('Share quotation', `${order.customer?.name || 'Customer'} · ${formatINR(order.totalAmount)}`, [
      { text: 'Quotation PDF', onPress: () => run('bill') },
      { text: 'Menu PDF', onPress: () => run('menu') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, []);

  const confirm = useCallback(
    (order: QuotationOrder) => {
      Alert.alert(
        'Confirm order?',
        `Convert the quotation for ${order.customer?.name || 'this customer'} (${formatINR(
          order.totalAmount,
        )}) into a confirmed order? A bill will be created and it will move to the Orders list.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Confirm order',
            onPress: async () => {
              setConfirmingId(order.id);
              try {
                await confirmQuotation(order.id).unwrap();
                showToast('Quotation confirmed — moved to Orders', 'success');
              } catch (e: any) {
                Alert.alert('Could not confirm', e?.data?.error || 'Please check your connection and try again.');
              } finally {
                setConfirmingId(null);
              }
            },
          },
        ],
      );
    },
    [confirmQuotation, showToast],
  );

  const renderItem = useCallback(
    ({ item }: { item: QuotationOrder }) => {
      const eventDate = quotationEventDate(item);
      const days = daysUntil(eventDate);
      const guests = quotationGuests(item);
      const sessions = quotationSessions(item);
      const age = ageInDays(item.createdAt);
      const stale = age > STALE_AFTER_DAYS;
      const passed = days !== null && days < 0;
      const ref = item.serialNumber ? `#${item.serialNumber}` : `#${item.id.slice(-6).toUpperCase()}`;
      const isConfirming = confirmingId === item.id;
      const isSharing = sharingId === item.id;

      return (
        <PressableScale
          style={styles.card}
          scaleTo={0.985}
          onPress={() => openQuotation(item)}
          accessibilityLabel={`Quotation for ${item.customer?.name || 'customer'}`}
        >
          <View style={styles.cardTop}>
            <Avatar name={item.customer?.name} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {item.customer?.name || 'Unknown customer'}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {ref}
                {item.eventName ? ` · ${item.eventName}` : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.amount}>{formatINRCompact(item.totalAmount)}</Text>
              <Text style={styles.amountCaption}>estimate</Text>
            </View>
          </View>

          <View style={styles.details}>
            <View style={styles.detailRow}>
              <Calendar size={14} color={passed ? Colors.error : Colors.textTertiary} />
              <Text style={[styles.detailText, passed && { color: Colors.error }]} numberOfLines={1}>
                {eventDate ? `${formatShortDate(eventDate)} · ${relativeDayLabel(days)}` : relativeDayLabel(null)}
              </Text>
            </View>
            {guests > 0 && (
              <View style={styles.detailRow}>
                <Users size={14} color={Colors.textTertiary} />
                <Text style={styles.detailText}>{guests.toLocaleString('en-IN')} guests</Text>
              </View>
            )}
            {sessions.length > 0 && (
              <View style={styles.sessionRow}>
                {sessions.slice(0, 3).map((s) => (
                  <View key={s} style={styles.session}>
                    <Text style={styles.sessionText}>{s}</Text>
                  </View>
                ))}
                {sessions.length > 3 && <Text style={styles.moreText}>+{sessions.length - 3}</Text>}
              </View>
            )}
          </View>

          <View style={styles.footer}>
            <View style={{ flex: 1, gap: 4 }}>
              <Pill
                label={age === 0 ? 'Created today' : `Created ${age}d ago`}
                icon={Hourglass}
                color={stale ? Colors.warning : Colors.textSecondary}
                bg={stale ? Colors.warningLight : Colors.surfaceSubtle}
              />
            </View>
            {isSharing ? (
              <View style={[styles.spinnerBox, { backgroundColor: Colors.infoLight }]}>
                <ActivityIndicator size="small" color={Colors.info} />
              </View>
            ) : (
              <QuickAction
                icon={Share2}
                color={Colors.info}
                bg={Colors.infoLight}
                onPress={() => share(item)}
                accessibilityLabel="Share quotation PDF"
                disabled={!!sharingId}
              />
            )}
            <PressableScale
              style={styles.confirmBtn}
              onPress={() => confirm(item)}
              disabled={isConfirming || !!confirmingId}
              accessibilityLabel="Confirm order"
              scaleTo={0.95}
            >
              {isConfirming ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <>
                  <CircleCheck size={17} color={Colors.white} strokeWidth={2.4} />
                  <Text style={styles.confirmText}>Confirm</Text>
                </>
              )}
            </PressableScale>
          </View>
        </PressableScale>
      );
    },
    [confirm, confirmingId, openQuotation, share, sharingId],
  );

  const listHeader = (
    <View style={styles.summaryRow}>
      <StatTile label="Pipeline" value={formatINRCompact(pipeline.value)} tone={Colors.primary} />
      <StatTile label="Active" value={pipeline.count} />
      <StatTile
        label={`Ageing ${STALE_AFTER_DAYS}d+`}
        value={pipeline.stale}
        tone={pipeline.stale ? Colors.warning : Colors.text}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Quotations"
        subtitle={isLoading ? 'Loading…' : `${quotations.length} open · ${formatINR(pipeline.value)} upcoming`}
        onBack={() => navigation.goBack()}
      >
        <SearchBar
          style={{ marginTop: 12 }}
          value={search}
          onChangeText={setSearch}
          placeholder="Search customer, phone, event or #"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={{ marginHorizontal: -Spacing.screen }}
        >
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} count={counts[f.key]} active={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>
      </ScreenHeader>

      {isLoading ? (
        <View style={styles.list}>
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </View>
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load quotations"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={quotations.length > 0 ? listHeader : undefined}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={6}
          refreshControl={
            <RefreshControl
              refreshing={isFetching && !isLoading}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon={ClipboardList}
              title={hasFilter ? 'No matching quotations' : 'No open quotations'}
              message={
                hasFilter
                  ? 'Try a different search or filter.'
                  : 'Orders saved with the Quotation status on the web will appear here.'
              }
              actionLabel={hasFilter ? 'Clear filters' : 'Refresh'}
              onAction={
                hasFilter
                  ? () => {
                      setFilter('all');
                      setSearch('');
                    }
                  : onRefresh
              }
            />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },
  list: { padding: Spacing.screen, paddingBottom: 40, flexGrow: 1 },

  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: Spacing.md },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { ...Typography.bodyBold, fontSize: 14.5, color: Colors.text },
  meta: { ...Typography.caption, fontSize: 11.5, color: Colors.textSecondary, marginTop: 1.5, ...TabularNums },
  amount: { fontFamily: Fonts.bold, fontSize: 15.5, color: Colors.text, letterSpacing: -0.3, ...TabularNums },
  amountCaption: { fontFamily: Fonts.regular, fontSize: 10.5, color: Colors.textTertiary, marginTop: 1 },

  details: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
    gap: 5,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailText: { fontFamily: Fonts.regular, flex: 1, fontSize: 12, color: Colors.textSecondary },
  sessionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  session: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.xs,
    backgroundColor: Colors.surfaceSubtle,
  },
  sessionText: { fontFamily: Fonts.medium, fontSize: 10.5, color: Colors.textSecondary },
  moreText: { fontFamily: Fonts.semiBold, fontSize: 10.5, color: Colors.textTertiary },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 9,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
  },
  spinnerBox: { width: 34, height: 34, borderRadius: Radii.sm, alignItems: 'center', justifyContent: 'center' },
  confirmBtn: {
    height: 34,
    minWidth: 104,
    paddingHorizontal: 12,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  confirmText: { fontFamily: Fonts.semiBold, color: Colors.white, fontSize: 12.5 },
});

export default QuotationsScreen;
