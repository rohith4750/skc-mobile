import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Layers, Pencil, Split, Trash2 } from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '../../theme/colors';
import { Card, PressableScale, StatusBadge, formatINR } from '../ui';
import { describeCalculation, getBulkAllocations, getCategoryMeta } from './expenseMeta';

type Props = {
  item: any;
  amounts: { amount: number; paid: number; balance: number; total: number; isShare: boolean };
  eventTitle?: string | null;
  onEdit: () => void;
  onDelete: () => void;
};

const ExpenseCard = ({ item, amounts, eventTitle, onEdit, onDelete }: Props) => {
  const meta = getCategoryMeta(item.category);
  const Icon = meta.icon;
  const recipient = String(item.recipient || '').trim();
  const description = String(item.description || item.notes || '').trim();
  const calc = describeCalculation(item.calculationDetails);
  const allocations = getBulkAllocations(item);
  const status = item.paymentStatus || (amounts.balance > 0 ? (amounts.paid > 0 ? 'partial' : 'pending') : 'paid');

  const subtitle = [recipient ? meta.label : 'Vendor / Staff', calc].filter(Boolean).join(' · ');

  return (
    <Card onPress={onEdit} style={styles.card}>
      <View style={styles.topRow}>
        <View style={[styles.iconTile, { backgroundColor: meta.bg }]}>
          <Icon size={20} color={meta.color} strokeWidth={2.1} />
        </View>
        <View style={styles.titleCol}>
          <Text style={styles.title} numberOfLines={1}>{recipient || meta.label}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>
        </View>
        <View style={styles.amountCol}>
          <Text style={styles.amount} numberOfLines={1}>{formatINR(amounts.amount)}</Text>
          {/* wrapper: StatusBadge sets alignSelf flex-start, which would pull it left in this right-aligned column */}
          <View>
            <StatusBadge status={status} size="sm" />
          </View>
        </View>
      </View>

      {!!description && (
        <Text style={styles.description} numberOfLines={2}>{description}</Text>
      )}

      <View style={styles.footer}>
        <View style={styles.footerInfo}>
          {!!eventTitle && (
            <View style={styles.eventPill}>
              <Layers size={12} color={Colors.textSecondary} />
              <Text style={styles.eventPillText} numberOfLines={1}>{eventTitle}</Text>
            </View>
          )}
          {allocations.length > 0 && (
            <View style={styles.eventPill}>
              <Split size={12} color={Colors.textSecondary} />
              <Text style={styles.eventPillText} numberOfLines={1}>
                {amounts.isShare ? `Share of ${formatINR(amounts.total)} · ` : ''}split across {allocations.length} events
              </Text>
            </View>
          )}
          {amounts.balance > 0 && (
            <Text style={styles.due} numberOfLines={1}>{formatINR(amounts.balance)} due</Text>
          )}
        </View>
        <PressableScale style={styles.actionBtn} onPress={onEdit} accessibilityLabel="Edit expense" hitSlop={4}>
          <Pencil size={16} color={Colors.text} strokeWidth={2.1} />
        </PressableScale>
        <PressableScale
          style={[styles.actionBtn, styles.actionBtnDanger]}
          onPress={onDelete}
          accessibilityLabel="Delete expense"
          hitSlop={4}
        >
          <Trash2 size={16} color={Colors.error} strokeWidth={2.1} />
        </PressableScale>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md, padding: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: { flex: 1, minWidth: 0 },
  title: { ...Typography.h3, color: Colors.text },
  subtitle: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  amountCol: { alignItems: 'flex-end', gap: 4, flexShrink: 0, maxWidth: '42%' },
  amount: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  description: {
    ...Typography.caption,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
    marginTop: 10,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  footerInfo: { flex: 1, minWidth: 0, gap: 4, alignItems: 'flex-start' },
  eventPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSubtle,
  },
  eventPillText: { flexShrink: 1, fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  due: { fontSize: 12, fontWeight: '700', color: Colors.error },
  actionBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnDanger: { backgroundColor: Colors.errorLight, borderColor: Colors.errorLight },
});

export default ExpenseCard;
