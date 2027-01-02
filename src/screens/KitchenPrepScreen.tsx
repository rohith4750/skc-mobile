import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  Platform,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  AlertTriangle,
  CalendarDays,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  LayoutList,
  MapPin,
  Share2,
  Users,
  UtensilsCrossed,
} from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../theme/colors';
import { AppSheet, Button, Card, Chip, EmptyState, IconButton, ScreenHeader, SkeletonCard, SyncStatusBanner } from '../components/ui';
import { useToast } from '../components/Toast';
import { useDeviceUpload } from '../components/useDeviceUpload';
import PrepItemRow from '../components/events/PrepItemRow';
import { sharePrepSheetPdf } from '../components/events/prepSheetHtml';
import {
  PrepOrderLine,
  addDaysToKey,
  formatDayLong,
  formatTime,
  keyToDate,
  relativeDayLabel,
  toDateKey,
  todayKey,
} from '../components/events/eventUtils';
import { useKitchenPrep } from '../services/eventsApi';
import { saveErrorText, useGetPrepTicksQuery, useSetPrepTickMutation } from '../services/sharedRecordsApi';

type ViewMode = 'meal' | 'items';

/** How often ticks made on other phones show up while this screen is open */
const TICK_REFRESH_MS = 20000;

const KitchenPrepScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const bottomPad = insets.bottom + 88;

  const [dateKey, setDateKey] = useState(todayKey);
  const [includeQuotations, setIncludeQuotations] = useState(true);
  const [mode, setMode] = useState<ViewMode>('meal');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showPicker, setShowPicker] = useState(false);
  const [sharing, setSharing] = useState(false);

  const isFocused = useIsFocused();
  const { currentData: doneKeys, error: ticksError, refetch: refetchTicks } = useGetPrepTicksQuery(dateKey, {
    refetchOnMountOrArgChange: true,
    pollingInterval: isFocused ? TICK_REFRESH_MS : 0,
  });
  const [setPrepTick] = useSetPrepTickMutation();
  const { failed: uploadFailed, retry: retryUpload } = useDeviceUpload('prep');
  const doneMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    doneKeys?.forEach((k) => { map[k] = true; });
    return map;
  }, [doneKeys]);

  const toggleDone = useCallback(
    async (key: string) => {
      // Ticks not loaded yet: we can't tell whether this tap should tick or untick
      if (!doneKeys) {
        showToast('Prep ticks are still loading. Try again in a moment.', 'info');
        return;
      }
      try {
        await setPrepTick({ dateKey, itemKey: key, done: !doneMap[key] }).unwrap();
      } catch (err) {
        showToast(saveErrorText(err, 'Could not save the tick'), 'error');
      }
    },
    [dateKey, doneKeys, doneMap, setPrepTick, showToast]
  );

  const { sheet, data, isLoading, isFetching, error, refetch: refetchOrders } = useKitchenPrep(dateKey, includeQuotations);
  const refetch = useCallback(() => {
    refetchOrders();
    refetchTicks();
  }, [refetchOrders, refetchTicks]);

  const today = todayKey();
  const tomorrow = addDaysToKey(today, 1);
  const rel = relativeDayLabel(dateKey);

  const changeDate = useCallback((key: string) => {
    setDateKey(key);
    setExpanded({});
  }, []);

  const toggle = useCallback((key: string) => setExpanded((prev) => ({ ...prev, [key]: !prev[key] })), []);

  const openOrder = useCallback(
    (order: any) => navigation.navigate('OrderDetail', { order }),
    [navigation]
  );
  const openLine = useCallback((line: PrepOrderLine) => openOrder(line.order), [openOrder]);

  const onPickerChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setShowPicker(false);
    if (date && event.type !== 'dismissed') {
      changeDate(toDateKey(date));
    }
  };

  const onShare = async () => {
    if (sharing) return;
    if (sheet.items.length === 0) {
      showToast('Nothing to share for this day', 'info');
      return;
    }
    try {
      setSharing(true);
      await sharePrepSheetPdf(sheet, { includeQuotations });
    } catch (e: any) {
      showToast(e?.message || 'Could not create the prep sheet', 'error');
    } finally {
      setSharing(false);
    }
  };

  const totalMealDishes = useMemo(
    () => sheet.meals.reduce((sum, m) => sum + m.items.length, 0),
    [sheet.meals]
  );
  const readyCount = useMemo(() => {
    if (mode === 'meal') {
      let count = 0;
      sheet.meals.forEach((m) => m.items.forEach((it) => { if (doneMap[`${m.type}:${it.menuItemId}`]) count += 1; }));
      return count;
    }
    return sheet.items.filter((it) => doneMap[`all:${it.menuItemId}`]).length;
  }, [mode, sheet.meals, sheet.items, doneMap]);
  const totalCheckCount = mode === 'meal' ? totalMealDishes : sheet.items.length;
  const readyPct = totalCheckCount > 0 ? Math.min(1, readyCount / totalCheckCount) : 0;

  const stats = useMemo(
    () => [
      { label: 'Events', value: sheet.orderCount.toLocaleString('en-IN'), icon: CalendarDays },
      { label: 'Plates', value: sheet.totalPlates.toLocaleString('en-IN'), icon: Users },
      { label: 'Dishes', value: sheet.items.length.toLocaleString('en-IN'), icon: UtensilsCrossed },
    ],
    [sheet]
  );

  const renderBody = () => {
    if (isLoading) {
      return (
        <View style={[styles.content, { paddingBottom: bottomPad }]}>
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </View>
      );
    }

    if (error && !data) {
      return (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load the prep list"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={refetch}
        />
      );
    }

    return (
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={Colors.primary} colors={[Colors.primary]} />
        }
      >
        <View style={styles.statRow}>
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <View key={s.label} style={styles.statTile}>
                <Icon size={16} color={Colors.primary} strokeWidth={2.2} />
                <Text style={styles.statValue} numberOfLines={1}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            );
          })}
        </View>

        {sheet.items.length === 0 ? (
          <EmptyState
            icon={ChefHat}
            title="Nothing to prep"
            message={`No pending or in-progress${includeQuotations ? ' (or quotation)' : ''} orders are catered on ${formatDayLong(dateKey)}.`}
            actionLabel={dateKey === today ? 'Check tomorrow' : 'Back to today'}
            onAction={() => changeDate(dateKey === today ? tomorrow : today)}
          />
        ) : (
          <>
            <Card style={{ marginBottom: 12, paddingVertical: 12, paddingHorizontal: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: Colors.textSecondary, letterSpacing: 0.4, textTransform: 'uppercase' }}>
                  Prep progress
                </Text>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: readyPct === 1 ? Colors.success : Colors.text, fontVariant: ['tabular-nums'] }}>
                  {readyCount} / {totalCheckCount} ready
                </Text>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: Colors.surfaceSubtle, overflow: 'hidden' }}>
                <View style={{ height: '100%', borderRadius: 3, width: `${readyPct * 100}%`, backgroundColor: readyPct === 1 ? Colors.success : Colors.primary }} />
              </View>
            </Card>

            <View style={styles.segment}>
              {([
                { value: 'meal', label: 'By meal', icon: LayoutList },
                { value: 'items', label: 'All dishes', icon: UtensilsCrossed },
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

            {mode === 'meal' ? (
              sheet.meals.map((meal) => (
                <Card key={meal.type} style={styles.mealCard}>
                  <View style={styles.mealHead}>
                    <View style={styles.mealIcon}>
                      <ChefHat size={18} color={Colors.primary} strokeWidth={2.1} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.mealTitle} numberOfLines={1}>{meal.label}</Text>
                      <Text style={styles.mealMeta} numberOfLines={1}>
                        {meal.plates > 0 ? `${meal.plates.toLocaleString('en-IN')} plates · ` : ''}
                        {meal.events.length} {meal.events.length === 1 ? 'event' : 'events'} · {meal.items.length}{' '}
                        {meal.items.length === 1 ? 'dish' : 'dishes'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.eventList}>
                    {meal.events.map((e, i) => (
                      <Pressable
                        key={`${e.orderId}-${i}`}
                        onPress={() => openOrder(e.order)}
                        style={styles.eventLine}
                        accessibilityRole="button"
                        accessibilityLabel={`Open order ${e.title}`}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.eventTitle} numberOfLines={1}>
                            {e.title}
                            {e.status === 'quotation' ? <Text style={styles.quoteTag}>  · Quotation</Text> : null}
                          </Text>
                          <View style={styles.eventMetaRow}>
                            {!!e.time && (
                              <View style={styles.eventMetaItem}>
                                <Clock size={12} color={Colors.textTertiary} />
                                <Text style={styles.eventMeta}>{formatTime(e.time)}</Text>
                              </View>
                            )}
                            {e.plates > 0 && (
                              <View style={styles.eventMetaItem}>
                                <Users size={12} color={Colors.textTertiary} />
                                <Text style={styles.eventMeta}>{e.plates}</Text>
                              </View>
                            )}
                            {!!e.venue && (
                              <View style={[styles.eventMetaItem, { flexShrink: 1 }]}>
                                <MapPin size={12} color={Colors.textTertiary} />
                                <Text style={[styles.eventMeta, { flexShrink: 1 }]} numberOfLines={1}>{e.venue}</Text>
                              </View>
                            )}
                          </View>
                        </View>
                        <ChevronRight size={16} color={Colors.textTertiary} />
                      </Pressable>
                    ))}
                  </View>

                  {meal.items.map((item, idx) => {
                    const key = `${meal.type}:${item.menuItemId}`;
                    return (
                      <PrepItemRow
                        key={key}
                        item={item}
                        expanded={!!expanded[key]}
                        onToggle={() => toggle(key)}
                        onOpenOrder={openLine}
                        checked={!!doneMap[key]}
                        onToggleCheck={() => toggleDone(key)}
                        isLast={idx === meal.items.length - 1}
                      />
                    );
                  })}
                </Card>
              ))
            ) : (
              <Card style={styles.mealCard}>
                {sheet.items.map((item, idx) => {
                  const key = `all:${item.menuItemId}`;
                  return (
                    <PrepItemRow
                      key={key}
                      item={item}
                      expanded={!!expanded[key]}
                      onToggle={() => toggle(key)}
                      onOpenOrder={openLine}
                      checked={!!doneMap[key]}
                      onToggleCheck={() => toggleDone(key)}
                      showMeal
                      isLast={idx === sheet.items.length - 1}
                    />
                  );
                })}
              </Card>
            )}

            <Button
              title={sharing ? 'Preparing PDF…' : 'Share prep sheet (PDF)'}
              icon={FileText}
              variant="secondary"
              loading={sharing}
              onPress={onShare}
              style={{ marginTop: 4 }}
            />
          </>
        )}
      </ScrollView>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Kitchen prep"
        subtitle={rel ? `${rel} · ${formatDayLong(dateKey)}` : formatDayLong(dateKey)}
        onBack={() => navigation.goBack()}
        right={
          sharing ? (
            <View style={styles.shareBusy}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : (
            <IconButton icon={Share2} onPress={onShare} accessibilityLabel="Share prep sheet as PDF" />
          )
        }
      >
        <View style={styles.dateBar}>
          <IconButton icon={ChevronLeft} onPress={() => changeDate(addDaysToKey(dateKey, -1))} accessibilityLabel="Previous day" />
          <Pressable
            onPress={() => setShowPicker(true)}
            style={styles.dateBtn}
            accessibilityRole="button"
            accessibilityLabel="Pick a date"
          >
            <CalendarDays size={16} color={Colors.primary} strokeWidth={2.2} />
            <Text style={styles.dateBtnText} numberOfLines={1}>
              {keyToDate(dateKey).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
            </Text>
          </Pressable>
          <IconButton icon={ChevronRight} onPress={() => changeDate(addDaysToKey(dateKey, 1))} accessibilityLabel="Next day" />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={{ marginHorizontal: -Spacing.screen }}
        >
          <Chip label="Today" active={dateKey === today} onPress={() => changeDate(today)} />
          <Chip label="Tomorrow" active={dateKey === tomorrow} onPress={() => changeDate(tomorrow)} />
          <Chip
            label="Include quotations"
            active={includeQuotations}
            onPress={() => setIncludeQuotations((v) => !v)}
          />
        </ScrollView>
        {uploadFailed ? (
          <View style={{ marginTop: 10 }}>
            <SyncStatusBanner message="Some ticks are still only on this phone" onRetry={retryUpload} />
          </View>
        ) : ticksError ? (
          <View style={{ marginTop: 10 }}>
            <SyncStatusBanner message="Couldn't update the prep ticks" onRetry={refetchTicks} />
          </View>
        ) : null}
      </ScreenHeader>

      {renderBody()}

      {showPicker && Platform.OS === 'android' && (
        <DateTimePicker value={keyToDate(dateKey)} mode="date" display="default" onChange={onPickerChange} />
      )}

      {Platform.OS === 'ios' && (
        <AppSheet
          visible={showPicker}
          onClose={() => setShowPicker(false)}
          title="Select date"
          avoidKeyboard={false}
          scrollable={false}
          footer={<Button title="Done" onPress={() => setShowPicker(false)} />}
        >
          <DateTimePicker
            value={keyToDate(dateKey)}
            mode="date"
            display="inline"
            accentColor={Colors.primary}
            onChange={onPickerChange}
          />
        </AppSheet>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.screen, flexGrow: 1 },

  shareBusy: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  dateBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  dateBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  dateBtnText: { fontSize: 14.5, fontWeight: '700', color: Colors.text },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },

  statRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statTile: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 4,
    ...Shadows.small,
  },
  statValue: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.5 },
  statLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.textSecondary },

  segment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceSubtle,
    marginBottom: 14,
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

  mealCard: { marginBottom: 14, paddingVertical: 14 },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mealIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealTitle: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  mealMeta: { fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary, marginTop: 1 },

  eventList: {
    marginTop: 12,
    marginBottom: 4,
    borderRadius: Radii.md,
    backgroundColor: Colors.accentLight,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  eventLine: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 6 },
  eventTitle: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  quoteTag: { fontSize: 12, fontWeight: '700', color: Colors.purple },
  eventMetaRow: { flexDirection: 'row', alignItems: 'center', columnGap: 12, marginTop: 2 },
  eventMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  eventMeta: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' },

  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    paddingHorizontal: 20,
    paddingTop: 10,
    ...Shadows.large,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 8 },
});

export default KitchenPrepScreen;
