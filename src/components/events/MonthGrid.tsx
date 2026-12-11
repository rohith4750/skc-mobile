import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../theme/colors';
import { IconButton, getStatusMeta } from '../ui';
import { toDateKey, todayKey } from './eventUtils';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MAX_DOTS = 3;

type Props = {
  /** any date inside the month to show */
  month: Date;
  selectedKey: string;
  /** dateKey -> statuses of the events on that day (one per event) */
  statusesByDay: Record<string, string[]>;
  monthEventCount: number;
  onSelect: (key: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
};

const MonthGrid = ({ month, selectedKey, statusesByDay, monthEventCount, onSelect, onPrev, onNext, onToday }: Props) => {
  const today = todayKey();
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const isCurrentMonth = (() => {
    const now = new Date();
    return now.getFullYear() === year && now.getMonth() === monthIndex;
  })();

  const weeks = useMemo(() => {
    const first = new Date(year, monthIndex, 1);
    const start = new Date(year, monthIndex, 1 - first.getDay());
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const rows = Math.ceil((first.getDay() + daysInMonth) / 7);
    return Array.from({ length: rows }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
        return { key: toDateKey(date), day: date.getDate(), inMonth: date.getMonth() === monthIndex };
      })
    );
  }, [year, monthIndex]);

  const title = month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <View style={styles.card}>
      <View style={styles.navRow}>
        <IconButton icon={ChevronLeft} onPress={onPrev} accessibilityLabel="Previous month" />
        <View style={styles.navTitleWrap}>
          <Text style={styles.navTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.navSub}>
            {monthEventCount} {monthEventCount === 1 ? 'event' : 'events'}
          </Text>
        </View>
        {!isCurrentMonth && (
          <Pressable onPress={onToday} style={styles.todayBtn} hitSlop={6} accessibilityRole="button" accessibilityLabel="Jump to today">
            <Text style={styles.todayBtnText}>Today</Text>
          </Pressable>
        )}
        <IconButton icon={ChevronRight} onPress={onNext} accessibilityLabel="Next month" />
      </View>

      <View style={styles.weekRow}>
        {WEEKDAYS.map((d, i) => (
          <Text key={`${d}${i}`} style={[styles.weekday, (i === 0) && { color: Colors.primary }]}>{d}</Text>
        ))}
      </View>

      {weeks.map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((cell) => {
            const statuses = statusesByDay[cell.key] || [];
            const isSelected = cell.key === selectedKey;
            const isToday = cell.key === today;
            const extra = statuses.length - MAX_DOTS;
            return (
              <Pressable
                key={cell.key}
                onPress={() => onSelect(cell.key)}
                style={styles.cell}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${cell.key}${statuses.length ? `, ${statuses.length} events` : ''}`}
              >
                <View
                  style={[
                    styles.dayCircle,
                    isToday && styles.dayToday,
                    isSelected && styles.daySelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      !cell.inMonth && styles.dayOutside,
                      isToday && styles.dayTodayText,
                      isSelected && styles.daySelectedText,
                    ]}
                  >
                    {cell.day}
                  </Text>
                </View>
                <View style={styles.dotRow}>
                  {statuses.slice(0, MAX_DOTS).map((s, i) => (
                    <View
                      key={i}
                      style={[styles.dot, { backgroundColor: getStatusMeta(s).color }, !cell.inMonth && { opacity: 0.4 }]}
                    />
                  ))}
                  {extra > 0 && <Text style={styles.moreText}>+{extra}</Text>}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 8,
    ...Shadows.small,
  },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, marginBottom: 8 },
  navTitleWrap: { flex: 1, alignItems: 'center' },
  navTitle: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  navSub: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: 1 },
  todayBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtnText: { fontSize: 12.5, fontWeight: '800', color: Colors.primary },
  weekRow: { flexDirection: 'row' },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.textTertiary,
    paddingVertical: 6,
  },
  cell: { width: `${100 / 7}%`, height: 50, alignItems: 'center', paddingTop: 3 },
  dayCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dayToday: { backgroundColor: Colors.primaryLight },
  daySelected: { backgroundColor: Colors.primary },
  dayText: { fontSize: 14, fontWeight: '600', color: Colors.text },
  dayOutside: { color: Colors.textTertiary, fontWeight: '500' },
  dayTodayText: { color: Colors.primary, fontWeight: '800' },
  daySelectedText: { color: Colors.white, fontWeight: '800' },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 10, marginTop: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  moreText: { fontSize: 8.5, fontWeight: '800', color: Colors.textSecondary },
});

export default MonthGrid;
