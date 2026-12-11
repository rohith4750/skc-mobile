import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '../../theme/colors';
import { Card, formatINR, formatINRCompact } from '../ui';
import { getCategoryMeta } from './expenseMeta';

export type CategoryTotal = { key: string; label: string; amount: number; count: number };

type Props = {
  heading: string;
  total: number;
  paid: number;
  pending: number;
  count: number;
  breakdown: CategoryTotal[];
  breakdownTotal: number;
  selectedCategory: string;
  onSelectCategory: (key: string) => void;
};

const COLLAPSED_ROWS = 5;

const ExpenseSummary = ({
  heading,
  total,
  paid,
  pending,
  count,
  breakdown,
  breakdownTotal,
  selectedCategory,
  onSelectCategory,
}: Props) => {
  const [expanded, setExpanded] = useState(false);
  const paidPct = total > 0 ? Math.min(1, paid / total) : 0;
  const rows = expanded ? breakdown : breakdown.slice(0, COLLAPSED_ROWS);
  const hiddenCount = breakdown.length - COLLAPSED_ROWS;

  return (
    <Card style={styles.card}>
      <Text style={styles.overline} numberOfLines={1}>{heading}</Text>
      <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {formatINR(total)}
      </Text>
      <Text style={styles.caption}>
        {count} {count === 1 ? 'record' : 'records'}
        {total > 0 ? ` · ${Math.round(paidPct * 100)}% paid` : ''}
      </Text>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${paidPct * 100}%` }]} />
      </View>

      <View style={styles.statRow}>
        <View style={styles.stat}>
          <View style={[styles.statDot, { backgroundColor: Colors.success }]} />
          <Text style={styles.statLabel}>Paid</Text>
          <Text style={styles.statValue} numberOfLines={1}>{formatINRCompact(paid)}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <View style={[styles.statDot, { backgroundColor: pending > 0 ? Colors.error : Colors.border }]} />
          <Text style={styles.statLabel}>Pending</Text>
          <Text style={[styles.statValue, pending > 0 && { color: Colors.error }]} numberOfLines={1}>
            {formatINRCompact(pending)}
          </Text>
        </View>
      </View>

      {breakdown.length > 0 && (
        <>
          <View style={styles.divider} />
          <Text style={styles.breakdownTitle}>By category</Text>
          {rows.map((row) => {
            const meta = getCategoryMeta(row.key);
            const Icon = meta.icon;
            const pct = breakdownTotal > 0 ? row.amount / breakdownTotal : 0;
            const active = selectedCategory === row.key;
            return (
              <Pressable
                key={row.key}
                onPress={() => onSelectCategory(active ? 'all' : row.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${row.label}, ${formatINR(row.amount)}. ${active ? 'Clear category filter' : 'Filter by this category'}`}
                style={({ pressed }) => [styles.row, active && styles.rowActive, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.rowIcon, { backgroundColor: meta.bg }]}>
                  <Icon size={16} color={meta.color} strokeWidth={2.2} />
                </View>
                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <Text style={[styles.rowLabel, active && { color: Colors.primary }]} numberOfLines={1}>
                      {row.label}
                    </Text>
                    <Text style={styles.rowAmount} numberOfLines={1}>{formatINRCompact(row.amount)}</Text>
                    <Text style={styles.rowPct}>{Math.round(pct * 100)}%</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { backgroundColor: meta.color, width: `${row.amount > 0 ? Math.max(2, pct * 100) : 0}%` },
                      ]}
                    />
                  </View>
                </View>
              </Pressable>
            );
          })}
          {hiddenCount > 0 && (
            <Pressable
              onPress={() => setExpanded((v) => !v)}
              style={styles.moreBtn}
              accessibilityRole="button"
              hitSlop={4}
            >
              <Text style={styles.moreText}>{expanded ? 'Show less' : `Show ${hiddenCount} more`}</Text>
              {expanded ? (
                <ChevronUp size={16} color={Colors.primary} />
              ) : (
                <ChevronDown size={16} color={Colors.primary} />
              )}
            </Pressable>
          )}
        </>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.lg },
  overline: { ...Typography.overline, color: Colors.textSecondary },
  total: { ...Typography.display, color: Colors.text, marginTop: 6 },
  caption: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceSubtle,
    overflow: 'hidden',
    marginTop: 14,
  },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: Colors.success },
  statRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  statDot: { width: 8, height: 8, borderRadius: 4 },
  statLabel: { ...Typography.caption, color: Colors.textSecondary },
  statValue: { ...Typography.bodyBold, color: Colors.text, flexShrink: 1 },
  statDivider: { width: 1, height: 20, backgroundColor: Colors.border, marginHorizontal: 12 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border, marginVertical: 16 },
  breakdownTitle: { ...Typography.overline, color: Colors.textSecondary, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: Radii.md,
  },
  rowActive: { backgroundColor: Colors.primaryLight },
  rowIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  rowLabel: { flex: 1, ...Typography.body, fontWeight: '600', color: Colors.text },
  rowAmount: { ...Typography.bodyBold, color: Colors.text },
  rowPct: { ...Typography.caption, color: Colors.textTertiary, width: 34, textAlign: 'right' },
  barTrack: { height: 5, borderRadius: 3, backgroundColor: Colors.surfaceSubtle, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    marginTop: 4,
  },
  moreText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
});

export default ExpenseSummary;
