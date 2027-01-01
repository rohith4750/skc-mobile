import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { ChevronDown, ChevronUp, Check } from 'lucide-react-native';
import { Colors, Radii, TabularNums } from '../../theme/colors';
import { PrepItem, PrepOrderLine, describePrepQuantity } from './eventUtils';

type Props = {
  item: PrepItem;
  expanded: boolean;
  onToggle: () => void;
  onOpenOrder: (line: PrepOrderLine) => void;
  /** show which meal each order line belongs to (all-items view) */
  showMeal?: boolean;
  isLast?: boolean;
  checked?: boolean;
  onToggleCheck?: () => void;
};

/** A dish to cook: name, required plates/quantity, optional ready toggle, and an expandable per-order breakdown. */
const PrepItemRow = ({ item, expanded, onToggle, onOpenOrder, showMeal, isLast, checked, onToggleCheck }: Props) => {
  const quantity = describePrepQuantity(item);
  const noteCount = item.orders.filter((o) => o.customization).length;

  return (
    <View style={[styles.wrap, !isLast && styles.divider]}>
      <Pressable
        onPress={onToggle}
        style={styles.row}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${item.name}, ${quantity || `${item.totalQuantity}`}`}
      >
        {onToggleCheck && (
          <Pressable
            onPress={onToggleCheck}
            hitSlop={10}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!checked }}
            accessibilityLabel={`Mark ${item.name} ready`}
            style={[
              {
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: 1.5,
                borderColor: checked ? Colors.success : Colors.border,
                backgroundColor: checked ? Colors.success : Colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              },
            ]}
          >
            {checked && <Check size={13} color={Colors.white} strokeWidth={3} />}
          </Pressable>
        )}
        <View style={{ flex: 1, opacity: checked ? 0.55 : 1 }}>
          <Text style={[styles.name, checked && { textDecorationLine: 'line-through' }]} numberOfLines={2}>{item.name}</Text>
          {!!item.nameTelugu && <Text style={styles.telugu} numberOfLines={1}>{item.nameTelugu}</Text>}
          <Text style={styles.meta} numberOfLines={1}>
            {item.orders.length} {item.orders.length === 1 ? 'order' : 'orders'}
            {noteCount > 0 ? ` · ${noteCount} ${noteCount === 1 ? 'note' : 'notes'}` : ''}
          </Text>
        </View>
        <View style={[styles.qtyCol, { opacity: checked ? 0.55 : 1 }]}>
          <Text style={[styles.qty, TabularNums]} numberOfLines={1}>
            {item.totalPlates > 0 ? item.totalPlates.toLocaleString('en-IN') : item.totalQuantity.toLocaleString('en-IN')}
          </Text>
          <Text style={styles.qtyUnit} numberOfLines={1}>
            {item.totalPlates > 0 ? 'plates' : item.unit || 'qty'}
          </Text>
        </View>
        {expanded ? (
          <ChevronUp size={18} color={Colors.textSecondary} />
        ) : (
          <ChevronDown size={18} color={Colors.textTertiary} />
        )}
      </Pressable>

      {expanded && (
        <View style={styles.breakdown}>
          {!!quantity && <Text style={styles.breakdownTotal}>Total required: {quantity}</Text>}
          {item.orders.map((line, idx) => (
            <Pressable
              key={`${line.orderId}-${idx}`}
              onPress={() => onOpenOrder(line)}
              style={styles.line}
              accessibilityRole="button"
              accessibilityLabel={`Open order for ${line.customerName}`}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.lineTitle} numberOfLines={1}>
                  {line.serialNumber ? `#${line.serialNumber} · ` : ''}
                  {line.eventName || line.customerName}
                </Text>
                <Text style={styles.lineMeta} numberOfLines={1}>
                  {[
                    showMeal ? line.mealLabel : '',
                    line.eventName ? line.customerName : '',
                    line.status === 'quotation' ? 'Quotation' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || line.customerName}
                </Text>
                {!!line.customization && <Text style={styles.note}>Note: {line.customization}</Text>}
              </View>
              <Text style={styles.lineQty}>
                {[
                  line.plates > 0 ? `${line.plates} pl` : '',
                  line.quantity > 1 || item.unit ? `${line.quantity}${item.unit ? ` ${item.unit}` : ''}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || `×${line.quantity}`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {},
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10 },
  name: { fontSize: 14.5, fontWeight: '700', color: Colors.text, letterSpacing: -0.1 },
  telugu: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  meta: { fontSize: 12, color: Colors.textTertiary, marginTop: 2, fontWeight: '500' },
  qtyCol: { alignItems: 'flex-end', minWidth: 56 },
  qty: { fontSize: 18, fontWeight: '800', color: Colors.primary, letterSpacing: -0.4 },
  qtyUnit: { fontSize: 10.5, fontWeight: '700', color: Colors.textTertiary, textTransform: 'uppercase', letterSpacing: 0.4 },
  breakdown: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 12,
  },
  breakdownTotal: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, paddingVertical: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 6 },
  lineTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  lineMeta: { fontSize: 11.5, color: Colors.textSecondary, marginTop: 1 },
  note: { fontSize: 11.5, fontStyle: 'italic', color: Colors.purple, marginTop: 3 },
  lineQty: { fontSize: 12.5, fontWeight: '800', color: Colors.text },
});

export default PrepItemRow;
