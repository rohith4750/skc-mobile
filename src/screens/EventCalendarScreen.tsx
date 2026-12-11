import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, SectionList, RefreshControl, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CalendarDays, CalendarX, List } from 'lucide-react-native';
import { Colors, Radii, Spacing } from '../theme/colors';
import { Chip, EmptyState, ScreenHeader, Skeleton, SkeletonCard } from '../components/ui';
import EventRow from '../components/events/EventRow';
import MonthGrid from '../components/events/MonthGrid';
import {
  CalendarEntry,
  formatDayLong,
  formatDayShort,
  keyToDate,
  normaliseStatus,
  relativeDayLabel,
  toDateKey,
  todayKey,
} from '../components/events/eventUtils';
import { useEventCalendar } from '../services/eventsApi';

type ViewMode = 'month' | 'agenda';

const STATUS_FILTERS = [
  { value: 'active', label: 'All active' },
  { value: 'quotation', label: 'Quotation' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]['value'];

const matchesFilter = (entry: CalendarEntry, filter: StatusFilter) => {
  const s = normaliseStatus(entry.status);
  if (filter === 'active') return s !== 'cancelled';
  return s === filter;
};

const sumPlates = (list: CalendarEntry[]) => list.reduce((sum, e) => sum + e.plates, 0);

const daySummary = (list: CalendarEntry[]) => {
  const plates = sumPlates(list);
  return `${list.length} ${list.length === 1 ? 'event' : 'events'}${plates > 0 ? ` · ${plates.toLocaleString('en-IN')} plates` : ''}`;
};

const EventCalendarScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const bottomPad = insets.bottom + 88;

  const [mode, setMode] = useState<ViewMode>('month');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedKey, setSelectedKey] = useState(todayKey);

  const { entries, isLoading, isFetching, error, refetch: refetchOrders } = useEventCalendar();
  const refetch = useCallback(() => {
    refetchOrders();
  }, [refetchOrders]);

  const filtered = useMemo(() => entries.filter((e) => matchesFilter(e, statusFilter)), [entries, statusFilter]);

  const byDay = useMemo(() => {
    const map: Record<string, CalendarEntry[]> = {};
    filtered.forEach((e) => {
      (map[e.dateKey] = map[e.dateKey] || []).push(e);
    });
    return map;
  }, [filtered]);

  const statusesByDay = useMemo(() => {
    const map: Record<string, string[]> = {};
    Object.keys(byDay).forEach((k) => {
      map[k] = byDay[k].map((e) => e.status);
    });
    return map;
  }, [byDay]);

  const monthPrefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  const monthEventCount = useMemo(
    () => filtered.filter((e) => e.dateKey.startsWith(monthPrefix)).length,
    [filtered, monthPrefix]
  );

  const agendaSections = useMemo(() => {
    const today = todayKey();
    return Object.keys(byDay)
      .filter((k) => k >= today)
      .sort()
      .map((k) => ({ key: k, title: k, data: byDay[k] }));
  }, [byDay]);

  const selectedEvents = byDay[selectedKey] || [];

  const goToMonth = useCallback(
    (offset: number) => {
      const next = new Date(month.getFullYear(), month.getMonth() + offset, 1);
      const now = new Date();
      const isCurrent = next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth();
      setMonth(next);
      setSelectedKey(isCurrent ? todayKey() : toDateKey(next));
    },
    [month]
  );

  const goToToday = useCallback(() => {
    const now = new Date();
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedKey(todayKey());
  }, []);

  const selectDay = useCallback(
    (key: string) => {
      setSelectedKey(key);
      const d = keyToDate(key);
      if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) {
        setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
      }
    },
    [month]
  );

  const openOrder = useCallback(
    (entry: CalendarEntry) => navigation.navigate('OrderDetail', { order: entry.order }),
    [navigation]
  );

  const refreshControl = (
    <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={Colors.primary} colors={[Colors.primary]} />
  );

  const dayHeading = (key: string) => {
    const rel = relativeDayLabel(key);
    return rel ? `${rel} · ${formatDayShort(key)}` : formatDayLong(key);
  };

  const renderBody = () => {
    if (isLoading) {
      return (
        <View style={[styles.content, { paddingBottom: bottomPad }]}>
          {mode === 'month' && <Skeleton height={330} radius={Radii.xl} style={{ marginBottom: 20 }} />}
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </View>
      );
    }

    if (error && entries.length === 0) {
      return (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load events"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={refetch}
        />
      );
    }

    if (mode === 'agenda') {
      return (
        <SectionList
          sections={agendaSections}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <EventRow entry={item} onPress={() => openOrder(item)} />}
          renderSectionHeader={({ section }) => {
            const rel = relativeDayLabel(section.key);
            return (
              <View style={styles.agendaHeader}>
                <View style={[styles.dateBadge, rel === 'Today' && styles.dateBadgeToday]}>
                  <Text style={[styles.dateBadgeDay, rel === 'Today' && styles.dateBadgeTodayText]}>
                    {keyToDate(section.key).getDate()}
                  </Text>
                  <Text style={[styles.dateBadgeMonth, rel === 'Today' && styles.dateBadgeTodayText]}>
                    {keyToDate(section.key).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.agendaTitle} numberOfLines={1}>
                    {rel || keyToDate(section.key).toLocaleDateString('en-IN', { weekday: 'long' })}
                  </Text>
                  <Text style={styles.agendaMeta} numberOfLines={1}>
                    {keyToDate(section.key).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })} · {daySummary(section.data)}
                  </Text>
                </View>
              </View>
            );
          }}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          ListEmptyComponent={
            <EmptyState
              icon={CalendarX}
              title="No upcoming events"
              message={statusFilter === 'active' ? 'New bookings will show up here.' : 'Try a different status filter.'}
              actionLabel={statusFilter === 'active' ? 'Refresh' : 'Show all active'}
              onAction={statusFilter === 'active' ? refetch : () => setStatusFilter('active')}
            />
          }
        />
      );
    }

    return (
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        <MonthGrid
          month={month}
          selectedKey={selectedKey}
          statusesByDay={statusesByDay}
          monthEventCount={monthEventCount}
          onSelect={selectDay}
          onPrev={() => goToMonth(-1)}
          onNext={() => goToMonth(1)}
          onToday={goToToday}
        />

        <View style={styles.dayHeader}>
          <Text style={styles.dayTitle} numberOfLines={1}>{dayHeading(selectedKey)}</Text>
          {selectedEvents.length > 0 && <Text style={styles.dayMeta}>{daySummary(selectedEvents)}</Text>}
        </View>

        {selectedEvents.length > 0 ? (
          selectedEvents.map((e) => <EventRow key={e.id} entry={e} onPress={() => openOrder(e)} />)
        ) : (
          <View style={styles.dayEmpty}>
            <CalendarX size={20} color={Colors.textTertiary} />
            <Text style={styles.dayEmptyText}>No events on this day</Text>
          </View>
        )}
      </ScrollView>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Event calendar"
        subtitle={mode === 'month' ? 'Catering schedule by event date' : `${agendaSections.length} upcoming days with events`}
        onBack={() => navigation.goBack()}
      >
        <View style={styles.segment}>
          {([
            { value: 'month', label: 'Month', icon: CalendarDays },
            { value: 'agenda', label: 'Agenda', icon: List },
          ] as const).map((opt) => {
            const active = mode === opt.value;
            const Icon = opt.icon;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setMode(opt.value)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Icon size={16} color={active ? Colors.primary : Colors.textSecondary} strokeWidth={2.2} />
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={{ marginHorizontal: -Spacing.screen }}
        >
          {STATUS_FILTERS.map((f) => (
            <Chip key={f.value} label={f.label} active={statusFilter === f.value} onPress={() => setStatusFilter(f.value)} />
          ))}
        </ScrollView>
      </ScreenHeader>

      {renderBody()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.screen, flexGrow: 1 },

  segment: {
    flexDirection: 'row',
    marginTop: 12,
    padding: 4,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceSubtle,
  },
  segmentBtn: {
    flex: 1,
    height: 40,
    borderRadius: Radii.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentBtnActive: { backgroundColor: Colors.surface },
  segmentText: { fontSize: 13.5, fontWeight: '600', color: Colors.textSecondary },
  segmentTextActive: { color: Colors.primary, fontWeight: '800' },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },

  dayHeader: { marginTop: 20, marginBottom: 12, gap: 2 },
  dayTitle: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  dayMeta: { fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary },
  dayEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 24,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.border,
  },
  dayEmptyText: { fontSize: 13.5, fontWeight: '600', color: Colors.textTertiary },

  agendaHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8, paddingBottom: 10 },
  dateBadge: {
    width: 44,
    height: 48,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBadgeToday: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dateBadgeDay: { fontSize: 17, fontWeight: '800', color: Colors.text, lineHeight: 20 },
  dateBadgeMonth: { fontSize: 9.5, fontWeight: '800', color: Colors.textSecondary, letterSpacing: 0.6 },
  dateBadgeTodayText: { color: Colors.white },
  agendaTitle: { fontSize: 15.5, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  agendaMeta: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: 1 },
});

export default EventCalendarScreen;
