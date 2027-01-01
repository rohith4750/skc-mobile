import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Clock, Globe, Inbox, MessageCircle, Phone, Sparkles } from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing, Typography, TabularNums } from '../theme/colors';
import { Avatar, Chip, EmptyState, PressableScale, ScreenHeader, SearchBar, SkeletonCard } from '../components/ui';
import { useListEnquiriesQuery, Enquiry } from '../services/salesApi';
import { Pill, QuickAction } from '../components/sales/SalesBits';
import {
  callPhone,
  enquiryWhatsAppGreeting,
  isWithinHours,
  openWhatsApp,
  sourceLabel,
  startOfToday,
  timeAgo,
} from '../components/sales/salesUtils';

type Period = 'all' | 'today' | 'week' | 'earlier';

const PERIODS: { key: Period; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'earlier', label: 'Earlier' },
];

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const periodOf = (e: Enquiry): Exclude<Period, 'all'>[] => {
  const t = new Date(e.createdAt).getTime();
  if (isNaN(t)) return ['earlier'];
  const out: Exclude<Period, 'all'>[] = [];
  if (t >= startOfToday()) out.push('today');
  if (t >= startOfToday() - WEEK_MS + 24 * 60 * 60 * 1000) out.push('week');
  else out.push('earlier');
  return out;
};

const EnquiriesScreen = ({ navigation }: any) => {
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<Period>('all');
  const [source, setSource] = useState<string>('all');

  const { data: enquiries = [], isLoading, isFetching, error, refetch } = useListEnquiriesQuery(undefined, {
    refetchOnMountOrArgChange: 30,
  });
  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const periodCounts = useMemo(() => {
    const counts: Record<Period, number> = { all: enquiries.length, today: 0, week: 0, earlier: 0 };
    enquiries.forEach((e) => periodOf(e).forEach((p) => (counts[p] += 1)));
    return counts;
  }, [enquiries]);

  const sources = useMemo(() => {
    const map = new Map<string, number>();
    enquiries.forEach((e) => {
      const label = sourceLabel(e.source);
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [enquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const isPhoneQuery = /^[0-9+\-() ]+$/.test(q) && q.replace(/\D/g, '').length >= 3;
    const qDigits = isPhoneQuery ? q.replace(/\D/g, '') : '';
    return enquiries.filter((e) => {
      if (period !== 'all' && !periodOf(e).includes(period)) return false;
      if (source !== 'all' && sourceLabel(e.source) !== source) return false;
      if (!q) return true;
      return (
        (e.name || '').toLowerCase().includes(q) ||
        (e.email || '').toLowerCase().includes(q) ||
        (e.subject || '').toLowerCase().includes(q) ||
        (e.message || '').toLowerCase().includes(q) ||
        (!!qDigits && (e.phone || '').replace(/\D/g, '').includes(qDigits))
      );
    });
  }, [enquiries, search, period, source]);

  const hasFilter = period !== 'all' || source !== 'all' || !!search.trim();
  const clearFilters = useCallback(() => {
    setPeriod('all');
    setSource('all');
    setSearch('');
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Enquiry }) => {
      const isNew = isWithinHours(item.createdAt, 24);
      return (
        <PressableScale
          style={styles.card}
          scaleTo={0.985}
          onPress={() => navigation.navigate('EnquiryDetail', { enquiry: item })}
          accessibilityLabel={`Enquiry from ${item.name}`}
        >
          <View style={styles.cardTop}>
            <Avatar name={item.name} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name || 'Unknown'}
              </Text>
              <Text style={styles.phone} numberOfLines={1}>
                {item.phone || 'No phone'}
              </Text>
            </View>
            <View style={styles.timeWrap}>
              <Clock size={12} color={isNew ? Colors.primary : Colors.textTertiary} strokeWidth={2.2} />
              <Text style={[styles.timeText, isNew && { color: Colors.primary }]}>{timeAgo(item.createdAt)}</Text>
            </View>
          </View>

          <View style={styles.body}>
            {!!item.subject && (
              <Text style={styles.subject} numberOfLines={1}>
                {item.subject}
              </Text>
            )}
            {!!item.message && (
              <Text style={styles.message} numberOfLines={2}>
                {item.message}
              </Text>
            )}
          </View>

          <View style={styles.footer}>
            <View style={styles.pills}>
              {isNew && <Pill label="New" color={Colors.primary} bg={Colors.primaryLight} icon={Sparkles} />}
              <Pill label={sourceLabel(item.source)} color={Colors.info} bg={Colors.infoLight} icon={Globe} />
            </View>
            <QuickAction
              icon={Phone}
              color={Colors.primary}
              bg={Colors.primaryLight}
              onPress={() => callPhone(item.phone)}
              accessibilityLabel={`Call ${item.name}`}
              disabled={!item.phone}
            />
            <QuickAction
              icon={MessageCircle}
              color={Colors.success}
              bg={Colors.successLight}
              onPress={() => openWhatsApp(item.phone, enquiryWhatsAppGreeting(item.name, item.subject))}
              accessibilityLabel={`WhatsApp ${item.name}`}
              disabled={!item.phone}
            />
          </View>
        </PressableScale>
      );
    },
    [navigation],
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Enquiries"
        subtitle={
          isLoading ? 'Loading…' : `${enquiries.length} total · ${periodCounts.today} today`
        }
        onBack={() => navigation.goBack()}
      >
        <SearchBar
          style={{ marginTop: 12 }}
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, phone, email or message"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={styles.chipScroll}
        >
          {PERIODS.map((p) => (
            <Chip
              key={p.key}
              label={p.label}
              active={period === p.key}
              count={periodCounts[p.key]}
              onPress={() => setPeriod(p.key)}
            />
          ))}
        </ScrollView>
        {sources.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.chipRow, { paddingTop: 8 }]}
            style={styles.chipScroll}
          >
            <Chip label="All sources" active={source === 'all'} onPress={() => setSource('all')} />
            {sources.map(([label, count]) => (
              <Chip
                key={label}
                icon={Globe}
                label={label}
                count={count}
                active={source === label}
                onPress={() => setSource(source === label ? 'all' : label)}
              />
            ))}
          </ScrollView>
        )}
      </ScreenHeader>

      {isLoading ? (
        <View style={styles.list}>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </View>
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load enquiries"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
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
              icon={Inbox}
              title={hasFilter ? 'No matching enquiries' : 'No enquiries yet'}
              message={
                hasFilter
                  ? 'Try a different search or filter.'
                  : 'Enquiries submitted on the website will show up here.'
              }
              actionLabel={hasFilter ? 'Clear filters' : 'Refresh'}
              onAction={hasFilter ? clearFilters : onRefresh}
            />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  chipScroll: { marginHorizontal: -Spacing.screen },
  chipRow: { gap: 6, paddingHorizontal: Spacing.screen, paddingTop: 10 },
  list: { paddingHorizontal: Spacing.screen, paddingTop: 10, paddingBottom: 40, flexGrow: 1 },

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
  phone: { ...Typography.caption, fontSize: 12, color: Colors.textSecondary, marginTop: 1, ...TabularNums },
  timeWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingTop: 2 },
  timeText: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.textTertiary },

  body: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
    gap: 3,
  },
  subject: { ...Typography.bodyBold, fontSize: 13.5, color: Colors.text },
  message: { fontFamily: Fonts.regular, fontSize: 12.5, lineHeight: 17, color: Colors.textSecondary },

  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  pills: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});

export default EnquiriesScreen;
