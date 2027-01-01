import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { ArrowDownToLine, ArrowUpFromLine, Minus, Plus } from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../theme/colors';
import { Button, Chip } from '../ui';
import { useToast } from '../Toast';
import { useRecordStockTransactionMutation } from '../../services/adminApi';
import { Field } from '../menu/FormField';
import BottomSheet from './BottomSheet';
import { LEVEL_META, formatQty, getStockLevel, toNum } from './inventoryUtils';

export type TxnType = 'in' | 'out';

type Props = {
  item: any | null;
  initialType: TxnType;
  visible: boolean;
  onClose: () => void;
};

const QUICK_STEPS = [1, 5, 10, 25];

const round2 = (n: number) => Math.round(n * 100) / 100;

const StockTransactionSheet = ({ item, initialType, visible, onClose }: Props) => {
  const { showToast } = useToast();
  const [type, setType] = useState<TxnType>(initialType);
  const [qtyText, setQtyText] = useState('1');
  const [priceText, setPriceText] = useState('');
  const [recordStockTransaction, { isLoading }] = useRecordStockTransactionMutation();

  // Reset each time the sheet opens for an item.
  useEffect(() => {
    if (visible) {
      setType(initialType);
      setQtyText('1');
      setPriceText('');
    }
  }, [visible, initialType, item?.id]);

  const unit = item?.unit || 'units';
  const current = toNum(item?.currentStock) ?? 0;
  const min = toNum(item?.minStock);
  const qty = Number(qtyText);
  const qtyValid = qtyText.trim() !== '' && isFinite(qty) && qty > 0;
  const after = round2(type === 'in' ? current + (qtyValid ? qty : 0) : current - (qtyValid ? qty : 0));
  const lastPrice = toNum(item?.price);
  const price = type === 'in' && priceText.trim() ? Number(priceText) : undefined;
  const priceValid = price === undefined || (isFinite(price) && price > 0);
  const insufficient = type === 'out' && qtyValid && after < 0;
  const afterLevel = getStockLevel(after, min);
  const isIn = type === 'in';
  const accent = isIn ? Colors.success : Colors.error;

  const setQty = (n: number) => setQtyText(String(Math.max(0, round2(n))));
  const step = (delta: number) => setQty((qtyValid ? qty : 0) + delta);

  const handleSubmit = async () => {
    if (!item) return;
    if (!qtyValid) {
      showToast('Enter a quantity greater than 0', 'error');
      return;
    }
    if (!priceValid) {
      showToast('Enter a valid price', 'error');
      return;
    }
    if (insufficient) {
      showToast(`Only ${formatQty(current)} ${unit} available`, 'error');
      return;
    }
    try {
      // The API validates type as lowercase 'in' | 'out'
      await recordStockTransaction({ id: item.id, type, quantity: qty, ...(price !== undefined ? { price } : {}) }).unwrap();
      showToast(
        isIn ? `Added ${formatQty(qty)} ${unit} to ${item.name}` : `Used ${formatQty(qty)} ${unit} of ${item.name}`,
        'success'
      );
      onClose();
    } catch (error: any) {
      showToast(error?.data?.error || "Couldn't record this stock entry", 'error');
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={item?.name || 'Stock entry'}
      subtitle={`In store: ${formatQty(current)} ${unit}${min !== null ? ` · Minimum ${formatQty(min)} ${unit}` : ''}`}
      footer={
        <Button
          title={qtyValid ? `${isIn ? 'Add' : 'Remove'} ${formatQty(qty)} ${unit}` : isIn ? 'Add stock' : 'Remove stock'}
          icon={isIn ? ArrowDownToLine : ArrowUpFromLine}
          onPress={handleSubmit}
          loading={isLoading}
          disabled={!qtyValid || insufficient}
          variant={isIn ? 'primary' : 'danger'}
        />
      }
    >
      {/* IN / OUT segmented control */}
      <View style={styles.segmented}>
        {(['in', 'out'] as TxnType[]).map((t) => {
          const active = type === t;
          const Icon = t === 'in' ? ArrowDownToLine : ArrowUpFromLine;
          const color = t === 'in' ? Colors.success : Colors.error;
          return (
            <Pressable
              key={t}
              onPress={() => setType(t)}
              style={[styles.segment, active && styles.segmentActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Icon size={16} color={active ? color : Colors.textSecondary} strokeWidth={2.3} />
              <Text style={[styles.segmentText, active && { color, fontWeight: '800' }]}>
                {t === 'in' ? 'Stock in' : 'Stock out'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Stepper */}
      <Text style={styles.label}>Quantity</Text>
      <View style={styles.stepper}>
        <Pressable
          onPress={() => step(-1)}
          style={({ pressed }) => [styles.stepBtn, pressed && { opacity: 0.7 }]}
          accessibilityLabel="Decrease quantity"
        >
          <Minus size={22} color={Colors.text} strokeWidth={2.6} />
        </Pressable>
        <View style={styles.qtyBox}>
          <TextInput
            style={[styles.qtyInput, { color: accent }]}
            value={qtyText}
            onChangeText={(t) => setQtyText(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            selectTextOnFocus
            maxLength={8}
            accessibilityLabel="Quantity"
          />
          <Text style={styles.qtyUnit} numberOfLines={1}>
            {unit}
          </Text>
        </View>
        <Pressable
          onPress={() => step(1)}
          style={({ pressed }) => [styles.stepBtn, { backgroundColor: accent, borderColor: accent }, pressed && { opacity: 0.85 }]}
          accessibilityLabel="Increase quantity"
        >
          <Plus size={22} color={Colors.white} strokeWidth={2.6} />
        </Pressable>
      </View>

      <View style={styles.quickRow}>
        {QUICK_STEPS.map((n) => (
          <Chip key={n} label={`+${n}`} onPress={() => step(n)} />
        ))}
        {!isIn && current > 0 && <Chip label={`All ${formatQty(current)}`} onPress={() => setQty(current)} />}
      </View>

      {isIn && (
        <Field
          label={`Price paid per ${unit}`}
          prefix="₹"
          value={priceText}
          onChangeText={(t) => setPriceText(t.replace(/[^0-9.]/g, ''))}
          placeholder={lastPrice ? `Last price ₹${lastPrice}` : 'Optional'}
          hint="Keeps dish costs and shopping lists up to date"
          keyboardType="decimal-pad"
          maxLength={10}
          error={priceValid ? undefined : 'Enter a valid price'}
          style={{ marginTop: 16, marginBottom: 0 }}
        />
      )}

      {/* Result preview */}
      <View style={[styles.preview, { backgroundColor: insufficient ? Colors.errorLight : LEVEL_META[afterLevel].bg }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.previewLabel}>{insufficient ? 'Not enough stock' : 'Stock after this entry'}</Text>
          <Text
            style={[styles.previewValue, { color: insufficient ? Colors.error : LEVEL_META[afterLevel].color }]}
            numberOfLines={1}
          >
            {insufficient ? `Only ${formatQty(current)} ${unit} available` : `${formatQty(after)} ${unit}`}
          </Text>
        </View>
        {!insufficient && (afterLevel === 'low' || afterLevel === 'out') && (
          <View style={styles.previewBadge}>
            <Text style={styles.previewBadgeText}>{LEVEL_META[afterLevel].label}</Text>
          </View>
        )}
      </View>
    </BottomSheet>
  );
};

export default StockTransactionSheet;

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', backgroundColor: Colors.surfaceSubtle, borderRadius: Radii.md, padding: 4, marginBottom: 18 },
  segment: {
    flex: 1,
    height: 44,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentActive: { backgroundColor: Colors.white, ...Shadows.small },
  segmentText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },

  label: { fontSize: 13, fontWeight: '700', color: Colors.text, marginBottom: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  qtyBox: {
    flex: 1,
    height: 72,
    borderRadius: Radii.lg,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyInput: { fontSize: 30, fontWeight: '800', textAlign: 'center', paddingVertical: 0, minWidth: 80, letterSpacing: -0.6 },
  qtyUnit: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, marginTop: -2 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },

  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radii.md,
  },
  previewLabel: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  previewValue: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3, marginTop: 2 },
  previewBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radii.pill, backgroundColor: Colors.white },
  previewBadgeText: { fontSize: 11, fontWeight: '800', color: Colors.error },
});
